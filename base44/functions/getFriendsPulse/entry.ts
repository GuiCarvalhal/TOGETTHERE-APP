import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { resolveMyMembers } from '../../shared/gatheringAcl.ts';
import { friendUserIds } from '../../shared/friends.ts';

// What the signed-in person's friends are up to, for the Friends box on Home.
// Three cheap, honest signals — nothing is inferred or invented:
//   • trips:    gatherings the person and a friend are both in that are running
//               or ahead, with their dates taken from the journey items (the
//               same source the rest of the app uses for a trip's range).
//   • stamps:   the newest countries a friend stamped in their passport.
//   • count:    how many people are marked as friends.
// Everything is read with the service role because it spans other accounts, and
// only the minimum needed to draw the box is returned.

const MAX_FRIENDS = 60;
const MAX_SHARED_GATHERINGS = 40;
const MAX_TRIPS = 3;
const MAX_STAMPS = 4;
const DAY_MS = 86400000;

function nameOf(account) {
  if (!account) return '';
  return String(account.display_name || account.full_name || account.email || '').trim();
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const friendIds = (await friendUserIds(base44, user.id)).slice(0, MAX_FRIENDS);
    if (!friendIds.length) return Response.json({ friendCount: 0, trips: [], stamps: [] });

    const { members: myRows } = await resolveMyMembers(base44, { id: user.id, email: user.email });
    const myGids = [...new Set((myRows || []).map((m) => m.gathering_id).filter(Boolean))];
    const myGidSet = new Set(myGids);

    const [friendRows, friendUsers] = await Promise.all([
      base44.asServiceRole.entities.Member.filter({ user_id: { $in: friendIds } }).catch(() => []),
      base44.asServiceRole.entities.User.filter({ id: { $in: friendIds } }).catch(() => []),
    ]);

    const accountById = new Map();
    for (const account of Array.isArray(friendUsers) ? friendUsers : (friendUsers && friendUsers.items) || []) {
      if (account && account.id) accountById.set(account.id, account);
    }

    // Which friends are in each gathering that I am also in.
    const friendsByGid = new Map();
    for (const row of Array.isArray(friendRows) ? friendRows : (friendRows && friendRows.items) || []) {
      const gid = row && row.gathering_id;
      if (!gid || !myGidSet.has(gid)) continue;
      if (!friendsByGid.has(gid)) friendsByGid.set(gid, new Set());
      friendsByGid.get(gid).add(row.user_id);
    }
    const sharedGids = [...friendsByGid.keys()].slice(0, MAX_SHARED_GATHERINGS);

    // ── Trips running now or ahead ────────────────────────────────────────────
    let trips = [];
    if (sharedGids.length) {
      const [gatherings, items] = await Promise.all([
        base44.asServiceRole.entities.Gathering.filter({ id: { $in: sharedGids } }).catch(() => []),
        base44.asServiceRole.entities.JourneyItem.filter({ gathering_id: { $in: sharedGids } }).catch(() => []),
      ]);

      const rangeByGid = new Map();
      for (const item of Array.isArray(items) ? items : (items && items.items) || []) {
        if (!item || item.is_deleted) continue;
        const start = Date.parse(item.start_datetime || '');
        if (!start) continue;
        const end = Date.parse(item.end_datetime || '') || start;
        const cur = rangeByGid.get(item.gathering_id) || { start: Infinity, end: -Infinity };
        cur.start = Math.min(cur.start, start);
        cur.end = Math.max(cur.end, end);
        rangeByGid.set(item.gathering_id, cur);
      }

      const now = Date.now();
      trips = (Array.isArray(gatherings) ? gatherings : (gatherings && gatherings.items) || [])
        .filter((g) => g && g.id && !g.is_deleted)
        .map((g) => {
          const range = rangeByGid.get(g.id);
          return range ? { id: g.id, name: g.name, start: range.start, end: range.end } : null;
        })
        .filter(Boolean)
        // A trip stays listed through its final day, then leaves the box.
        .filter((t) => t.end >= now - DAY_MS)
        .sort((a, b) => a.start - b.start)
        .slice(0, MAX_TRIPS)
        .map((t) => ({
          gathering_id: t.id,
          name: t.name,
          start_date: new Date(t.start).toISOString(),
          ongoing: t.start <= now && t.end >= now,
          days_until: Math.max(0, Math.ceil((t.start - now) / DAY_MS)),
          friends: [...(friendsByGid.get(t.id) || [])]
            .map((uid) => ({
              user_id: uid,
              full_name: nameOf(accountById.get(uid)),
              photo: (accountById.get(uid) || {}).photo || '',
            }))
            .filter((f) => f.full_name)
            .slice(0, 4),
        }));
    }

    // ── Newest passport stamps from friends ───────────────────────────────────
    const stampPage = await base44.asServiceRole.entities.PassportCountry.filter(
      { status: 'visited', target_user_keys: { $in: friendIds } },
      { sort: '-created_date', limit: 12 }
    ).catch(() => []);
    const stampRows = Array.isArray(stampPage) ? stampPage : (stampPage && stampPage.items) || [];
    const friendIdSet = new Set(friendIds);
    const stamps = stampRows
      .map((row) => {
        if (!row || !row.country_code) return null;
        const uid = (row.target_user_keys || []).find((key) => friendIdSet.has(key));
        if (!uid) return null;
        const account = accountById.get(uid);
        return {
          user_id: uid,
          full_name: nameOf(account),
          photo: (account || {}).photo || '',
          country_code: row.country_code,
          created_date: row.created_date || null,
        };
      })
      .filter((row) => row && row.full_name)
      .slice(0, MAX_STAMPS);

    return Response.json({ friendCount: friendIds.length, trips, stamps });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}