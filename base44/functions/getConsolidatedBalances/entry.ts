import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { fetchUsdRates, convertViaUsd } from '../../shared/currencyRates.ts';
import {
  PARTICIPANT_ROLES,
  asArray,
  collectMyRows,
  isUserId,
  myMemberQueries,
  normEmail,
  rowBelongsToUser,
  userIdentity,
} from '../../shared/userIdentity.ts';

// Consolidated expense summary for Home: what the signed-in person still owes,
// and is still owed, across every live gathering — grouped by PERSON, not by
// trip. A gathering whose payments were finalized by its owner (settled_at) no
// longer contributes, so a closed-out trip never piles up here forever.
//
// Only debts that actually involve this person are computed. Each expense is
// read pairwise — "I paid, so you owe me your share" / "you paid, so I owe you
// mine" — instead of running a group-wide settle-up and keeping the legs that
// touch me. The group settle-up pairs people by amount, so a third party could
// end up on a leg that had nothing to do with me; pairwise can't.
//
// Identity follows the app standard (shared/userIdentity.ts): account ids, with
// every leftover e-mail-keyed row of the SAME person treated as that person, so
// a duplicate row is never shown as somebody else who owes money.
const asArraySafe = (res) => asArray(res);
const round2 = (n) => Math.round(n * 100) / 100;

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const svc = base44.asServiceRole.entities;
    const identity = userIdentity(user);
    const currency = String(user.home_currency || 'USD').toUpperCase();

    // Every member row of mine, in every gathering — including a legacy
    // e-mail-keyed duplicate of me, which is still me.
    const found = [];
    for (const query of myMemberQueries(identity)) {
      found.push(...asArraySafe(await svc.Member.filter(query)));
    }
    const myRows = collectMyRows(found, identity);

    // gathering id -> the member rows that are mine inside it
    const myRowIdsByGathering = {};
    const gatheringIds = [];
    myRows.forEach((row) => {
      if (!row.gathering_id || !PARTICIPANT_ROLES.includes(row.role)) return;
      if (!myRowIdsByGathering[row.gathering_id]) {
        myRowIdsByGathering[row.gathering_id] = new Set();
        gatheringIds.push(row.gathering_id);
      }
      myRowIdsByGathering[row.gathering_id].add(row.id);
    });

    const empty = {
      currency,
      approximate: false,
      people: [],
      total_owed_to_me: 0,
      total_i_owe: 0,
      open_count: 0,
      settled_count: 0,
    };
    if (!gatheringIds.length) return Response.json(empty);

    const gatherings = asArraySafe(await svc.Gathering.filter({ id: { $in: gatheringIds } }))
      .filter((g) => g && g.is_deleted !== true);
    const open = gatherings.filter((g) => !g.settled_at);
    const settledCount = gatherings.length - open.length;
    const openIds = open.map((g) => g.id);
    const nameById = Object.fromEntries(gatherings.map((g) => [g.id, g.name || '']));
    if (!openIds.length) {
      return Response.json({ ...empty, settled_count: settledCount });
    }

    // One rate table for every expense paid in a currency other than the
    // person's home currency. Without it the original amount is used and the
    // payload says the numbers are approximate, so a total is never mislabeled.
    let rates = null;
    try {
      rates = await fetchUsdRates(process.env.OPENEXCHANGERATES_APP_ID);
    } catch {
      rates = null;
    }
    let approximate = false;
    const toHome = (amount, from) => {
      const src = String(from || 'USD').toUpperCase();
      const value = Number(amount || 0);
      if (src === currency) return value;
      if (!rates) { approximate = true; return value; }
      const converted = convertViaUsd(value, src, currency, rates);
      if (converted == null) { approximate = true; return value; }
      return converted;
    };

    const [expenses, splits, memberRows] = await Promise.all([
      svc.Expense.filter({ gathering_id: { $in: openIds } }),
      svc.ExpenseSplit.filter({ gathering_id: { $in: openIds } }),
      svc.Member.filter({ gathering_id: { $in: openIds } }),
    ]);

    const memberById = {};
    asArraySafe(memberRows).forEach((m) => { if (m?.id) memberById[m.id] = m; });

    const liveExpenses = asArraySafe(expenses).filter((e) => e && e.is_deleted !== true);
    const splitsByExpense = {};
    asArraySafe(splits).forEach((s) => {
      if (!s || !s.expense_id) return;
      if (!splitsByExpense[s.expense_id]) splitsByExpense[s.expense_id] = [];
      splitsByExpense[s.expense_id].push(s);
    });

    // member row id -> { net, gathering_ids }, only for people other than me
    const counterparties = {};
    const addTo = (rowId, amount, gatheringId) => {
      if (!rowId || !amount) return;
      const row = memberById[rowId];
      if (!row || rowBelongsToUser(row, identity)) return; // never count me as somebody else
      if (!counterparties[rowId]) counterparties[rowId] = { net: 0, gathering_ids: [] };
      counterparties[rowId].net += amount;
      if (!counterparties[rowId].gathering_ids.includes(gatheringId)) {
        counterparties[rowId].gathering_ids.push(gatheringId);
      }
    };

    liveExpenses.forEach((expense) => {
      const myRowIds = myRowIdsByGathering[expense.gathering_id];
      if (!myRowIds || !myRowIds.size) return;
      const payerRowId = expense.payer_member_id;
      const payerRow = memberById[payerRowId];
      if (!payerRow) return;
      const total = Number(expense.amount || 0);
      if (!total) return;
      const converted = toHome(expense.amount, expense.currency);
      const rows = splitsByExpense[expense.id] || [];
      const iAmPayer = myRowIds.has(payerRowId);

      rows.forEach((split) => {
        if (!split.member_id || myRowIds.has(split.member_id)) return; // my own share
        const ratio = total ? Number(split.amount || 0) / total : 0;
        if (!ratio) return;
        const share = converted * ratio;
        // I paid: they owe me their share. Somebody else paid: I owe them mine.
        if (iAmPayer) addTo(split.member_id, share, expense.gathering_id);
      });

      if (!iAmPayer) {
        const myShare = rows
          .filter((split) => myRowIds.has(split.member_id))
          .reduce((sum, split) => {
            const ratio = total ? Number(split.amount || 0) / total : 0;
            return sum + converted * ratio;
          }, 0);
        if (myShare) addTo(payerRowId, -myShare, expense.gathering_id);
      }
    });

    // ── Collapse the member rows into PEOPLE ─────────────────────────────────
    // The same person has one row per trip, and a legacy duplicate inside a trip,
    // so everything owed to them across trips has to read as one line.
    const persons = {};
    Object.keys(counterparties).forEach((rowId) => {
      const row = memberById[rowId] || {};
      const key = isUserId(row.user_id) ? row.user_id : (normEmail(row.email) || row.user_id || rowId);
      if (!key) return;
      if (!persons[key]) persons[key] = { key, net: 0, gathering_ids: [], row };
      persons[key].net += counterparties[rowId].net;
      counterparties[rowId].gathering_ids.forEach((gid) => {
        if (!persons[key].gathering_ids.includes(gid)) persons[key].gathering_ids.push(gid);
      });
    });

    const accountIds = Object.keys(persons).filter(isUserId);
    const accounts = accountIds.length
      ? asArraySafe(await svc.User.filter({ id: { $in: accountIds } }))
      : [];
    const accountById = {};
    accounts.forEach((a) => { if (a?.id) accountById[a.id] = a; });

    let totalOwedToMe = 0;
    let totalIOwe = 0;
    const people = Object.keys(persons)
      .map((key) => {
        const person = persons[key];
        const row = person.row || {};
        const account = accountById[key] || null;
        const net = round2(person.net);
        if (net > 0) totalOwedToMe += net;
        else totalIOwe += -net;
        return {
          key,
          user_id: isUserId(key) ? key : '',
          name: account?.display_name || account?.full_name || row.full_name || (String(key).includes('@') ? String(key) : ''),
          photo: account?.photo || account?.picture || row.photo || '',
          net,
          gatherings: person.gathering_ids.map((gid) => nameById[gid]).filter(Boolean).slice(0, 3),
        };
      })
      .filter((p) => Math.abs(p.net) > 0.01)
      .sort((a, b) => Math.abs(b.net) - Math.abs(a.net));

    return Response.json({
      currency,
      approximate,
      people,
      total_owed_to_me: round2(totalOwedToMe),
      total_i_owe: round2(totalIOwe),
      open_count: openIds.length,
      settled_count: settledCount,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}