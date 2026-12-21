// Friends are one-way marks the owner keeps on their own account: "this person
// is in my circle". They exist so a host can drop someone straight into a
// gathering in one tap, and so Home can show what those people are up to.
//
// The mark stores a snapshot of the person's name/photo, but every surface
// resolves the CURRENT account record instead, so a renamed or re-photographed
// friend never shows a stale face. An account that no longer resolves (deleted
// user) is dropped rather than rendered as a nameless row.

const MAX_FRIENDS = 200;

// A mark must point at an account. Older marks were sometimes saved with the
// person's e-mail in friend_user_id; those can never resolve to an account and
// would break every `id: { $in: [...] }` query that mixes them with real ids,
// so they are dropped here, once, for every caller.
const RECORD_ID = /^[a-f0-9]{24}$/i;

export function normalizeFriendEmail(value) {
  return String(value || '').trim().toLowerCase();
}

// The owner's friend accounts, one entry per person. A duplicate mark (two
// taps, two devices) never reaches a caller as two rows.
export async function friendUserIds(base44, userId) {
  if (!userId) return [];
  const rows = await base44.asServiceRole.entities.Friend
    .filter({ created_by_id: userId })
    .catch(() => []);
  const list = Array.isArray(rows) ? rows : (rows && rows.items) || [];
  const seen = new Set();
  const ids = [];
  for (const row of list) {
    const uid = String((row && row.friend_user_id) || '').trim();
    if (!uid || uid === userId || seen.has(uid) || !RECORD_ID.test(uid)) continue;
    seen.add(uid);
    ids.push(uid);
    if (ids.length >= MAX_FRIENDS) break;
  }
  return ids;
}

// The owner's friends as addable people, carrying their current account name,
// photo and address (the address is what lets an add skip someone who is
// already inside a gathering through a legacy email-linked member row).
export async function resolveFriendContacts(base44, userId) {
  const ids = await friendUserIds(base44, userId);
  if (!ids.length) return [];

  const users = await base44.asServiceRole.entities.User
    .filter({ id: { $in: ids } })
    .catch(() => []);
  const list = Array.isArray(users) ? users : (users && users.items) || [];
  const byId = new Map();
  for (const u of list) {
    if (u && u.id) byId.set(u.id, u);
  }

  return ids
    .map((uid) => {
      const account = byId.get(uid);
      if (!account) return null;
      const name = String(account.display_name || account.full_name || '').trim();
      const email = normalizeFriendEmail(account.email);
      const fallback = email.split('@')[0] || '';
      return {
        user_id: uid,
        full_name: name || fallback,
        first_name: (name || fallback).split(/\s+/)[0] || '',
        photo: account.photo || '',
        email,
      };
    })
    .filter(Boolean);
}