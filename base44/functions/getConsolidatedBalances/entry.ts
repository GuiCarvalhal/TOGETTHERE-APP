import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { fetchUsdRates, convertViaUsd } from '../../shared/currencyRates.ts';

// Consolidated expense summary for Home: what the signed-in person still owes,
// and is still owed, across every live gathering — grouped by PERSON, not by
// trip. A gathering whose payments were finalized by its owner (settled_at) no
// longer contributes, so a closed-out trip never piles up here forever.
//
// Balances are computed exactly like the Running Balance screen (payer credited,
// per-person splits debited, greedy settle-up), then only the settle-up legs
// that touch this person are kept and netted per counterparty. Everything is
// converted to the person's home currency through the same conversion path the
// expense form uses.
const PARTICIPANT_ROLES = ['owner', 'admin', 'member'];
const norm = (v) => String(v || '').trim().toLowerCase();
const asArray = (res) => (Array.isArray(res) ? res : (res && res.items) || []);
const round2 = (n) => Math.round(n * 100) / 100;
// Older rows sometimes carry a person's e-mail where an account id belongs, so
// every lookup below splits the two: ids go to an id query, e-mails to an e-mail
// query. Mixing them would make the whole query fail.
const RECORD_ID = /^[a-f0-9]{24}$/i;
const isRecordId = (v) => RECORD_ID.test(String(v || ''));

function settleUp(balances) {
  const creditors = [];
  const debtors = [];
  Object.entries(balances).forEach(([id, v]) => {
    const r = Math.round(v * 100) / 100;
    if (r > 0.01) creditors.push({ id, amt: r });
    else if (r < -0.01) debtors.push({ id, amt: -r });
  });
  creditors.sort((a, b) => b.amt - a.amt);
  debtors.sort((a, b) => b.amt - a.amt);
  const txns = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amt, creditors[j].amt);
    txns.push({ from: debtors[i].id, to: creditors[j].id, amount: Math.round(pay * 100) / 100 });
    debtors[i].amt -= pay;
    creditors[j].amt -= pay;
    if (debtors[i].amt < 0.01) i += 1;
    if (creditors[j].amt < 0.01) j += 1;
  }
  return txns;
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const svc = base44.asServiceRole.entities;
    const currency = String(user.home_currency || 'USD').toUpperCase();

    // Gatherings I take part in as a participant (a viewer is never part of an
    // expense), with the member row that identifies me inside each one.
    const myRows = [
      ...asArray(await svc.Member.filter({ user_id: user.id })),
      ...asArray(await svc.Member.filter({ email: norm(user.email) })),
    ];
    const myMember = {};
    myRows.forEach((m) => {
      if (m && m.gathering_id && PARTICIPANT_ROLES.includes(m.role) && !myMember[m.gathering_id]) {
        myMember[m.gathering_id] = m;
      }
    });
    const gatheringIds = Object.keys(myMember);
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

    const gatherings = asArray(await svc.Gathering.filter({ id: { $in: gatheringIds } }))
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

    const expenses = asArray(await svc.Expense.filter({ gathering_id: { $in: openIds } }))
      .filter((e) => e && e.is_deleted !== true);
    const splits = asArray(await svc.ExpenseSplit.filter({ gathering_id: { $in: openIds } }));

    // Per-gathering balances: the payer is credited the converted amount, each
    // split debited the same proportion of that converted amount (so the splits
    // always sum exactly to the expense, whatever the rate).
    const balancesByGathering = {};
    const expenseById = {};
    expenses.forEach((e) => {
      expenseById[e.id] = e;
      if (!balancesByGathering[e.gathering_id]) balancesByGathering[e.gathering_id] = {};
      const bal = balancesByGathering[e.gathering_id];
      bal[e.payer_member_id] = (bal[e.payer_member_id] || 0) + toHome(e.amount, e.currency);
    });
    splits.forEach((s) => {
      const e = expenseById[s.expense_id];
      if (!e) return;
      const bal = balancesByGathering[e.gathering_id];
      if (!bal) return;
      const total = Number(e.amount || 0);
      const ratio = total ? Number(s.amount || 0) / total : 0;
      bal[s.member_id] = (bal[s.member_id] || 0) - toHome(e.amount, e.currency) * ratio;
    });

    // Per person: net of every settle-up leg that touches me (+ = they owe me).
    const counterparties = {};
    open.forEach((g) => {
      const bal = balancesByGathering[g.id];
      const me = myMember[g.id];
      if (!bal || !me) return;
      settleUp(bal).forEach((tx) => {
        if (tx.from !== me.id && tx.to !== me.id) return;
        const other = tx.from === me.id ? tx.to : tx.from;
        const signed = tx.to === me.id ? tx.amount : -tx.amount;
        if (!counterparties[other]) counterparties[other] = { net: 0, gathering_ids: [] };
        counterparties[other].net += signed;
        if (!counterparties[other].gathering_ids.includes(g.id)) {
          counterparties[other].gathering_ids.push(g.id);
        }
      });
    });

    const memberIds = Object.keys(counterparties);
    const memberIdList = memberIds.filter(isRecordId);
    const memberEmailList = memberIds.filter((v) => !isRecordId(v)).map(norm);
    const memberRows = [
      ...(memberIdList.length ? asArray(await svc.Member.filter({ id: { $in: memberIdList } })) : []),
      ...(memberEmailList.length ? asArray(await svc.Member.filter({ email: { $in: memberEmailList } })) : []),
    ];
    const memberById = {};
    const memberByEmail = {};
    memberRows.forEach((m) => {
      memberById[m.id] = m;
      if (m.email) memberByEmail[norm(m.email)] = m;
    });
    const rowFor = (key) => memberById[key] || memberByEmail[norm(key)] || {};

    // The person behind each member row, resolved from their account when the
    // stored reference is a real id or e-mail.
    const accountKeys = [...new Set(memberRows.map((m) => m.user_id).filter(Boolean))];
    const accountIds = accountKeys.filter(isRecordId);
    const accountEmails = accountKeys.filter((v) => !isRecordId(v)).map(norm);
    const accounts = [
      ...(accountIds.length ? asArray(await svc.User.filter({ id: { $in: accountIds } })) : []),
      ...(accountEmails.length ? asArray(await svc.User.filter({ email: { $in: accountEmails } })) : []),
    ];
    const accountById = {};
    accounts.forEach((a) => { accountById[a.id] = a; });
    accounts.forEach((a) => { if (a.email) accountById[norm(a.email)] = a; });

    // Group by PERSON, not by member row: a person has one member row per trip,
    // so everything you owe them across trips has to read as one line.
    const persons = {};
    memberIds.forEach((id) => {
      const row = rowFor(id);
      const key = row.user_id || norm(row.email) || id;
      if (!persons[key]) persons[key] = { key, net: 0, gathering_ids: [], row };
      persons[key].net += counterparties[id].net;
      counterparties[id].gathering_ids.forEach((gid) => {
        if (!persons[key].gathering_ids.includes(gid)) persons[key].gathering_ids.push(gid);
      });
    });

    let totalOwedToMe = 0;
    let totalIOwe = 0;
    const people = Object.keys(persons)
      .map((key) => {
        const person = persons[key];
        const row = person.row || {};
        const account = accountById[key] || accountById[norm(key)] || accountById[row.user_id] || null;
        const net = round2(person.net);
        if (net > 0) totalOwedToMe += net;
        else totalIOwe += -net;
        return {
          key,
          user_id: row.user_id || (isRecordId(key) ? key : ''),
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