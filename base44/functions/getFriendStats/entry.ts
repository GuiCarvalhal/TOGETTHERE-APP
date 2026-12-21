import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { resolveMyMembers } from '../../shared/gatheringAcl.ts';
import { friendUserIds } from '../../shared/friends.ts';
import { computeAchievementStatsBatch } from '../../shared/achievementStats.ts';

// The comparable numbers behind a friend circle, for the My Friends box on Home
// and the friends page:
//   • gatherings_together: live gatherings the person and the friend are both in
//   • shared_places:       destinations they have both been to
//   • expenses_paid:       expenses the friend paid that the person was part of
//   • stats:               their achievement counters, so the awards comparison
//                          uses the same badge catalog the shelf uses (client)
// Everything is read with the service role because it spans other accounts, and
// only counts plus the minimum identity needed to draw a face are returned.

const MAX_FRIENDS = 60;
const MAX_GATHERINGS = 400;

const asArray = (value) => (Array.isArray(value) ? value : (value && value.items) || []);
const normEmail = (value) => String(value || '').trim().toLowerCase();

function placeOf(item) {
  const label = item?.to_place?.city
    || item?.place?.city
    || item?.location_to
    || item?.location_name
    || item?.to_place?.country
    || item?.place?.country;
  return label ? String(label).trim().toLowerCase() : '';
}

function nameOf(account) {
  if (!account) return '';
  return String(account.display_name || account.full_name || account.email || '').trim();
}

const DAY_MS = 86400000;

// Country a journey item happened in, used for the "countries in common" read.
function countryOf(item) {
  const label = item?.to_place?.country || item?.place?.country || item?.from_place?.country;
  return label ? String(label).trim().toLowerCase() : '';
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    // friendUserIds drops legacy marks saved with an e-mail instead of an account
    // id: those never resolve, and one of them in this list makes the account
    // query below fail, which used to leave the whole circle without indicators.
    const friendIds = (await friendUserIds(base44, user.id)).slice(0, MAX_FRIENDS);
    if (!friendIds.length) return Response.json({ friendCount: 0, me: null, friends: [] });

    // ── My own memberships and the friends' accounts ─────────────────────────
    const [{ members: myRows }, friendAccounts] = await Promise.all([
      resolveMyMembers(base44, { id: user.id, email: user.email }),
      base44.asServiceRole.entities.User.filter({ id: { $in: friendIds } }).catch(() => []),
    ]);

    const accounts = asArray(friendAccounts).filter((account) => account && account.id);
    const accountIds = new Set(accounts.map((account) => account.id));

    // Every ACL key of this circle mapped back to its account, so a passport row
    // stamped with either the id or the email still lands on the right person.
    const idByAclKey = new Map();
    idByAclKey.set(user.id, user.id);
    if (normEmail(user.email)) idByAclKey.set(normEmail(user.email), user.id);
    for (const account of accounts) {
      idByAclKey.set(account.id, account.id);
      const email = normEmail(account.email);
      if (email) idByAclKey.set(email, account.id);
    }
    const aclKeys = [...idByAclKey.keys()];
    const myGatherings = new Set(asArray(myRows).map((row) => row.gathering_id).filter(Boolean));

    const emails = [...new Set(accounts.map((account) => normEmail(account.email)).filter(Boolean))];
    const userByEmail = new Map();
    for (const account of accounts) {
      const email = normEmail(account.email);
      if (email) userByEmail.set(email, account.id);
    }

    const [idRows, emailRows] = await Promise.all([
      base44.asServiceRole.entities.Member.filter({ user_id: { $in: friendIds } }).catch(() => []),
      emails.length
        ? base44.asServiceRole.entities.Member.filter({ email: { $in: emails } }).catch(() => [])
        : Promise.resolve([]),
    ]);

    const rowsByFriend = new Map();
    const seenRowIds = new Set();
    const pushRow = (userId, row) => {
      if (!userId || !row || !row.id || seenRowIds.has(row.id)) return;
      seenRowIds.add(row.id);
      if (!rowsByFriend.has(userId)) rowsByFriend.set(userId, []);
      rowsByFriend.get(userId).push(row);
    };
    for (const row of asArray(idRows)) pushRow(accountIds.has(row.user_id) ? row.user_id : '', row);
    for (const row of asArray(emailRows)) pushRow(userByEmail.get(normEmail(row.email)), row);

    // ── Everything those gatherings hold, fetched once ───────────────────────
    const gatheringIds = [...new Set([
      ...myGatherings,
      ...[...rowsByFriend.values()].flat().map((row) => row.gathering_id).filter(Boolean),
    ])].slice(0, MAX_GATHERINGS);

    const [gatheringRows, itemRows, expenseRows, statsMap] = await Promise.all([
      gatheringIds.length
        ? base44.asServiceRole.entities.Gathering.filter({ id: { $in: gatheringIds } }).catch(() => [])
        : Promise.resolve([]),
      gatheringIds.length
        ? base44.asServiceRole.entities.JourneyItem.filter({ gathering_id: { $in: gatheringIds } }).catch(() => [])
        : Promise.resolve([]),
      gatheringIds.length
        ? base44.asServiceRole.entities.Expense.filter({ gathering_id: { $in: gatheringIds } }).catch(() => [])
        : Promise.resolve([]),
      computeAchievementStatsBatch(base44.asServiceRole.entities, [user, ...accounts]),
    ]);

    // Manual passport stamps: a country added by hand counts as visited even
    // when no journey item carries it.
    const passportRows = await base44.asServiceRole.entities.PassportCountry
      .filter({ status: 'visited', target_user_keys: { $in: aclKeys } })
      .catch(() => []);

    const liveGatherings = new Set(
      asArray(gatheringRows).filter((g) => g && !g.is_deleted).map((g) => g.id)
    );

    // Places per LIVE gathering, so a shared-places count never rescans every
    // item and a trashed trip cannot claim a place you never went to.
    const placesByGathering = new Map();
    for (const item of asArray(itemRows)) {
      if (!item || item.is_deleted || !liveGatherings.has(item.gathering_id)) continue;
      const label = placeOf(item);
      if (!label) continue;
      if (!placesByGathering.has(item.gathering_id)) placesByGathering.set(item.gathering_id, new Set());
      placesByGathering.get(item.gathering_id).add(label);
    }

    const myPlaces = new Set();
    for (const gatheringId of myGatherings) {
      for (const place of placesByGathering.get(gatheringId) || []) myPlaces.add(place);
    }

    // Expenses someone paid that I was part of, counted per payer.
    const myKeys = new Set([user.id, normEmail(user.email)].filter(Boolean));
    const paidForMeBy = new Map();
    for (const expense of asArray(expenseRows)) {
      if (!expense || expense.is_deleted) continue;
      if (!myGatherings.has(expense.gathering_id)) continue;
      const payer = expense.payer_user_id;
      if (!payer) continue;
      if (!(expense.participant_user_ids || []).some((key) => myKeys.has(key))) continue;
      paidForMeBy.set(payer, (paidForMeBy.get(payer) || 0) + 1);
    }

    // ── Trip windows, countries and the shared ledger ─────────────────────────
    // A trip's window comes from its own journey items (the dates the app shows)
    // with the legacy gathering dates as a fallback.
    const rangeByGathering = new Map();
    const nameByGathering = new Map();
    const countriesByGathering = new Map();
    for (const gathering of asArray(gatheringRows)) {
      if (!gathering || !liveGatherings.has(gathering.id)) continue;
      nameByGathering.set(gathering.id, gathering.name || '');
      const start = gathering.start_date ? Date.parse(gathering.start_date) : NaN;
      const end = gathering.end_date ? Date.parse(gathering.end_date) : NaN;
      if (Number.isFinite(start) || Number.isFinite(end)) {
        rangeByGathering.set(gathering.id, {
          start: Number.isFinite(start) ? start : end,
          end: Number.isFinite(end) ? end : start,
        });
      }
    }
    for (const item of asArray(itemRows)) {
      if (!item || item.is_deleted || !liveGatherings.has(item.gathering_id)) continue;
      const start = item.start_datetime ? Date.parse(item.start_datetime) : NaN;
      const end = item.end_datetime ? Date.parse(item.end_datetime) : start;
      const range = rangeByGathering.get(item.gathering_id);
      const min = Math.min(range?.start ?? Infinity, Number.isFinite(start) ? start : Infinity);
      const max = Math.max(range?.end ?? -Infinity, Number.isFinite(end) ? end : -Infinity);
      if (Number.isFinite(min) || Number.isFinite(max)) {
        rangeByGathering.set(item.gathering_id, {
          start: Number.isFinite(min) ? min : max,
          end: Number.isFinite(max) ? max : min,
        });
      }
      const country = countryOf(item);
      if (country) {
        if (!countriesByGathering.has(item.gathering_id)) countriesByGathering.set(item.gathering_id, new Set());
        countriesByGathering.get(item.gathering_id).add(country);
      }
    }

    const countriesByUser = new Map();
    const addCountry = (userId, country) => {
      if (!userId || !country) return;
      if (!countriesByUser.has(userId)) countriesByUser.set(userId, new Set());
      countriesByUser.get(userId).add(country);
    };
    for (const row of asArray(passportRows)) {
      if (!row || !row.country_code) continue;
      const owner = (row.target_user_keys || [])
        .map((key) => idByAclKey.get(normEmail(key)) || idByAclKey.get(key))
        .find(Boolean);
      addCountry(owner, String(row.country_code).trim().toLowerCase());
    }
    const addJourneyCountries = (userId, gatheringIdsForUser) => {
      for (const gatheringId of gatheringIdsForUser) {
        for (const country of countriesByGathering.get(gatheringId) || []) addCountry(userId, country);
      }
    };
    addJourneyCountries(user.id, myGatherings);
    const myCountries = countriesByUser.get(user.id) || new Set();

    const friends = accounts
      .map((account) => {
        const userId = account.id;
        const gatheringIdsForFriend = new Set(
          (rowsByFriend.get(userId) || []).map((row) => row.gathering_id).filter(Boolean)
        );

        const sharedGatherings = [...gatheringIdsForFriend]
          .filter((gatheringId) => myGatherings.has(gatheringId) && liveGatherings.has(gatheringId));
        const together = sharedGatherings.length;

        const places = new Set();
        for (const gatheringId of gatheringIdsForFriend) {
          for (const place of placesByGathering.get(gatheringId) || []) places.add(place);
        }
        const sharedPlaces = [...places].filter((place) => myPlaces.has(place)).length;

        addJourneyCountries(userId, gatheringIdsForFriend);
        const friendCountries = countriesByUser.get(userId) || new Set();
        const countriesInCommon = [...friendCountries].filter((country) => myCountries.has(country)).length;

        // Days on the road together, the longest single trip, and the most
        // recent / next trip the two of you share.
        const now = Date.now();
        let daysTogether = 0;
        let longestDays = 0;
        let longestName = '';
        let lastEnd = 0;
        let lastName = '';
        let nextStart = Infinity;
        let nextName = '';
        let nextOngoing = false;
        for (const gatheringId of sharedGatherings) {
          const range = rangeByGathering.get(gatheringId);
          const start = range?.start ?? null;
          const end = range?.end ?? start;
          const days = start && end ? Math.max(1, Math.round((end - start) / DAY_MS) + 1) : 1;
          daysTogether += days;
          if (days > longestDays) {
            longestDays = days;
            longestName = nameByGathering.get(gatheringId) || '';
          }
          if (end && end < now && end > lastEnd) {
            lastEnd = end;
            lastName = nameByGathering.get(gatheringId) || '';
          }
          if (end && end >= now && start && start < nextStart) {
            nextStart = start;
            nextName = nameByGathering.get(gatheringId) || '';
            nextOngoing = start <= now;
          }
        }

        // Expenses both of you were part of — the dinners you actually shared.
        const friendKeys = new Set([userId, normEmail(account.email)].filter(Boolean));
        const sharedSet = new Set(sharedGatherings);
        let sharedExpenses = 0;
        for (const expense of asArray(expenseRows)) {
          if (!expense || expense.is_deleted || !sharedSet.has(expense.gathering_id)) continue;
          const participants = expense.participant_user_ids || [];
          if (participants.some((key) => myKeys.has(key)) && participants.some((key) => friendKeys.has(key))) {
            sharedExpenses += 1;
          }
        }

        return {
          user_id: userId,
          full_name: nameOf(account),
          photo: account.photo || account.picture || '',
          gatherings_together: together,
          shared_places: sharedPlaces,
          expenses_paid: paidForMeBy.get(userId) || 0,
          shared_expenses: sharedExpenses,
          countries_in_common: countriesInCommon,
          days_together: daysTogether,
          longest_trip_days: longestDays,
          longest_trip_name: longestName,
          last_trip_at: lastEnd ? new Date(lastEnd).toISOString() : '',
          last_trip_name: lastName,
          next_trip_at: Number.isFinite(nextStart) ? new Date(nextStart).toISOString() : '',
          next_trip_name: nextName,
          next_trip_ongoing: nextOngoing,
          stats: statsMap.get(userId) || null,
        };
      })
      .filter((friend) => friend.full_name);

    return Response.json({
      friendCount: friendIds.length,
      me: { stats: statsMap.get(user.id) || null },
      friends,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}