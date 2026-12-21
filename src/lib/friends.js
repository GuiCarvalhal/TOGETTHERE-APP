import { base44 } from '@/api/base44Client';

// The signed-in person's friend marks, one row per person. A duplicate mark (two
// taps, two devices) collapses to the first row, so every surface that lists
// friends renders each person exactly once.
export async function loadFriends() {
  const page = await base44.entities.Friend.list({ sort: '-created_date', limit: 200 });
  const rows = Array.isArray(page) ? page : (page?.items || []);
  const seen = new Set();
  const out = [];
  for (const row of rows) {
    const uid = (row.friend_user_id || '').trim();
    if (!uid || seen.has(uid)) continue;
    seen.add(uid);
    out.push(row);
  }
  return out;
}

// The mark keeps a snapshot of the person so a row still reads if their account
// is gone; every list resolves the current account when it can.
export function friendMarkFor(person) {
  return {
    friend_user_id: person.user_id,
    friend_name: person.full_name || '',
    friend_email: person.email || '',
    friend_photo: person.photo || '',
  };
}

export function addFriend(person) {
  return base44.entities.Friend.create(friendMarkFor(person));
}

export function removeFriend(rowId) {
  return base44.entities.Friend.delete(rowId);
}