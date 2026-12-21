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

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const friendIds = (await friendUserIds(base44, user.id)).slice(0, MAX_FRIENDS);
    if (!friendIds.length) return Response.json({ friendCount: 0, me: null, friends: [] });

    // ── My own memberships and the friends' accounts ─────────────────────────
    const [{ members: myRows }, friendAccounts] = await Promise.all([
      resolveMyMembers(base44, { id: user.id, email: user.email }),
      base44.asServiceRole.entities.User.filter({ id: { $in: friendIds } }).catch(() => []),
    ]);

    const accounts = asArray(friendAccounts).filter((account) => account && account.id);
    const accountIds = new Set(accounts.map((account) => account.id));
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

    const friends = accounts
      .map((account) => {
        const userId = account.id;
        const gatheringIdsForFriend = new Set(
          (rowsByFriend.get(userId) || []).map((row) => row.gathering_id).filter(Boolean)
        );

        const together = [...gatheringIdsForFriend]
          .filter((gatheringId) => myGatherings.has(gatheringId) && liveGatherings.has(gatheringId))
          .length;

        const places = new Set();
        for (const gatheringId of gatheringIdsForFriend) {
          for (const place of placesByGathering.get(gatheringId) || []) places.add(place);
        }
        const sharedPlaces = [...places].filter((place) => myPlaces.has(place)).length;

        return {
          user_id: userId,
          full_name: nameOf(account),
          photo: account.photo || account.picture || '',
          gatherings_together: together,
          shared_places: sharedPlaces,
          expenses_paid: paidForMeBy.get(userId) || 0,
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