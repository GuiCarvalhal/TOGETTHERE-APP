// Achievement counters. Single source of truth: the awards shelf
// (getAchievements), the weekly unlock check (notifyAchievements) and the friend
// comparisons (getFriendStats) all read these numbers, so the badges shown, the
// badges announced and the awards compared can never disagree.
//
// Counts ONLY: the badge catalog and every label live in the client, so this
// stays a cheap aggregation and the copy follows the app language.
//
// computeAchievementStatsBatch runs the whole thing in a fixed number of queries
// for any number of people, so comparing a whole friend circle costs the same as
// reading one person's shelf.

const MAX_GATHERINGS = 200;
const MAX_UNION_GATHERINGS = 400;

const asArray = (value) => (Array.isArray(value) ? value : (value && value.items) || []);
const normEmail = (value) => String(value || '').trim().toLowerCase();

export function emptyAchievementStats() {
  return {
    daysActive: 0,
    gatherings: 0,
    organizer: 0,
    captain: 0,
    companions: 0,
    segments: 0,
    flights: 0,
    stays: 0,
    destinations: 0,
    expenses: 0,
    currencies: 0,
    mailboxes: 0,
    imports: 0,
    notes: 0,
    activity: 0,
    families: 0,
    familySize: 0,
    profile: 0,
  };
}

// The label a journey item contributes to "destinations" — the same one the
// awards shelf has always used.
function destinationOf(item) {
  const label = item?.to_place?.country
    || item?.to_place?.city
    || item?.place?.country
    || item?.place?.city
    || item?.location_to
    || item?.location_name;
  return label ? String(label).trim().toLowerCase() : '';
}

// Achievement counters for MANY people at once. Returns a Map keyed by user id;
// a person with no data at all is simply absent from it.
export async function computeAchievementStatsBatch(svc, users) {
  const result = new Map();
  const list = (users || []).filter((u) => u && u.id);
  if (!list.length) return result;

  const ids = [...new Set(list.map((u) => u.id))];
  const emails = [...new Set(list.map((u) => normEmail(u.email)).filter(Boolean))];
  const idSet = new Set(ids);
  const userByEmail = new Map();
  for (const user of list) {
    const email = normEmail(user.email);
    if (email) userByEmail.set(email, user.id);
  }

  // ── Memberships (id-keyed rows first, then legacy email-linked ones) ──────
  const [idRows, emailRows] = await Promise.all([
    svc.Member.filter({ user_id: { $in: ids } }).catch(() => []),
    emails.length ? svc.Member.filter({ email: { $in: emails } }).catch(() => []) : Promise.resolve([]),
  ]);

  const rowsByUser = new Map();
  const seenRowIds = new Set();
  const pushRow = (userId, row) => {
    if (!userId || !row || !row.id || seenRowIds.has(row.id)) return;
    seenRowIds.add(row.id);
    if (!rowsByUser.has(userId)) rowsByUser.set(userId, []);
    rowsByUser.get(userId).push(row);
  };
  for (const row of asArray(idRows)) pushRow(idSet.has(row.user_id) ? row.user_id : '', row);
  for (const row of asArray(emailRows)) pushRow(userByEmail.get(normEmail(row.email)), row);

  // ── Everything that hangs off those gatherings, fetched once ─────────────
  const gatheringIds = [...new Set(
    [...rowsByUser.values()].flat().map((m) => m.gathering_id).filter(Boolean)
  )].slice(0, MAX_UNION_GATHERINGS);

  const [gatheringRows, memberRows, itemRows, expenseRows] = await Promise.all([
    gatheringIds.length ? svc.Gathering.filter({ id: { $in: gatheringIds } }).catch(() => []) : Promise.resolve([]),
    gatheringIds.length ? svc.Member.filter({ gathering_id: { $in: gatheringIds } }).catch(() => []) : Promise.resolve([]),
    gatheringIds.length ? svc.JourneyItem.filter({ gathering_id: { $in: gatheringIds } }).catch(() => []) : Promise.resolve([]),
    gatheringIds.length ? svc.Expense.filter({ gathering_id: { $in: gatheringIds } }).catch(() => []) : Promise.resolve([]),
  ]);

  const gatheringById = new Map();
  for (const gathering of asArray(gatheringRows)) {
    if (gathering?.id) gatheringById.set(gathering.id, gathering);
  }

  const groupByGathering = (rows) => {
    const map = new Map();
    for (const row of asArray(rows)) {
      if (!row || !row.gathering_id) continue;
      if (!map.has(row.gathering_id)) map.set(row.gathering_id, []);
      map.get(row.gathering_id).push(row);
    }
    return map;
  };
  const membersByGathering = groupByGathering(memberRows);
  const itemsByGathering = groupByGathering(itemRows);
  const expensesByGathering = groupByGathering(expenseRows);

  // ── Each person's own contributions, grouped by owner ────────────────────
  const [noteRows, importRows, mailboxRows, activityRows, familyRows] = await Promise.all([
    svc.JourneyNote.filter({ created_by_id: { $in: ids } }).catch(() => []),
    svc.JourneyInboxItem.filter({ owner_user_id: { $in: ids }, status: 'filed' }).catch(() => []),
    svc.InboxConnection.filter({ target_user_id: { $in: ids } }).catch(() => []),
    svc.Activity.filter({ actor_user_id: { $in: ids } }).catch(() => []),
    svc.Family.filter({ $or: [{ owner_user_id: { $in: ids } }, { member_user_ids: { $in: ids } }] }).catch(() => []),
  ]);

  const countBy = (rows, field) => {
    const map = new Map();
    for (const row of asArray(rows)) {
      const key = row && row[field];
      if (!key) continue;
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  };
  const notesBy = countBy(noteRows, 'created_by_id');
  const importsBy = countBy(importRows, 'owner_user_id');
  const mailboxesBy = countBy(mailboxRows, 'target_user_id');
  const activityBy = countBy(activityRows, 'actor_user_id');

  const familiesByUser = new Map();
  for (const family of asArray(familyRows)) {
    if (!family) continue;
    const members = new Set([family.owner_user_id, ...(family.member_user_ids || [])].filter(Boolean));
    for (const userId of members) {
      if (!idSet.has(userId)) continue;
      if (!familiesByUser.has(userId)) familiesByUser.set(userId, []);
      familiesByUser.get(userId).push(family);
    }
  }

  // ── One pass per person over the rows already in memory ──────────────────
  for (const user of list) {
    const userId = user.id;
    const email = normEmail(user.email);
    const memberRowsForUser = rowsByUser.get(userId) || [];

    const roles = { owner: 0, admin: 0, member: 0, viewer: 0 };
    for (const row of memberRowsForUser) {
      if (roles[row.role] !== undefined) roles[row.role] += 1;
    }

    const myGatherings = [...new Set(memberRowsForUser.map((m) => m.gathering_id).filter(Boolean))]
      .slice(0, MAX_GATHERINGS);

    let organizer = 0;
    const coTravelers = new Set();
    const destinations = new Set();
    let segments = 0;
    let flights = 0;
    let stays = 0;
    const currencies = new Set();
    let expenses = 0;

    for (const gatheringId of myGatherings) {
      const gathering = gatheringById.get(gatheringId);
      if (gathering && (gathering.owner_user_id === userId || gathering.created_by_id === userId)) {
        organizer += 1;
      }

      for (const member of membersByGathering.get(gatheringId) || []) {
        const key = member.user_id || normEmail(member.email);
        if (!key) continue;
        if (key === userId || (email && key === email)) continue;
        coTravelers.add(key);
      }

      for (const item of itemsByGathering.get(gatheringId) || []) {
        if (!item || item.is_deleted) continue;
        segments += 1;
        if (item.type === 'flight') flights += 1;
        if (item.type === 'hotel') stays += 1;
        const label = destinationOf(item);
        if (label) destinations.add(label);
      }

      for (const expense of expensesByGathering.get(gatheringId) || []) {
        if (!expense || expense.is_deleted) continue;
        expenses += 1;
        if (expense.currency) currencies.add(expense.currency);
      }
    }

    const familyList = familiesByUser.get(userId) || [];
    const familySize = familyList.reduce((max, f) => Math.max(max, (f.member_user_ids || []).length), 0);

    // ── Profile depth: the four things that make a member discoverable ──────
    let profile = 0;
    if (user.photo || user.picture) profile += 1;
    if (user.home_city) profile += 1;
    if (Array.isArray(user.interests) && user.interests.length) profile += 1;
    if (Array.isArray(user.dietary_preferences) && user.dietary_preferences.length) profile += 1;

    const createdAt = Date.parse(user.created_date || '') || Date.now();

    result.set(userId, {
      daysActive: Math.max(0, Math.floor((Date.now() - createdAt) / 86400000)),
      gatherings: myGatherings.length,
      organizer,
      captain: roles.admin + roles.owner,
      companions: coTravelers.size,
      segments,
      flights,
      stays,
      destinations: destinations.size,
      expenses,
      currencies: currencies.size,
      mailboxes: mailboxesBy.get(userId) || 0,
      imports: importsBy.get(userId) || 0,
      notes: notesBy.get(userId) || 0,
      activity: activityBy.get(userId) || 0,
      families: familyList.length,
      familySize,
      profile,
    });
  }

  return result;
}

// Achievement counters for ONE user.
export async function computeAchievementStats(svc, user) {
  const batch = await computeAchievementStatsBatch(svc, [user]);
  return batch.get(user?.id) || emptyAchievementStats();
}