// USER IDENTITY — client mirror of base44/shared/userIdentity.ts.
//
// App standard: a person is identified by their account id (`user.id`) and
// nothing else. E-mail is contact information, never an identity. The one
// exception is a membership row that is still an unclaimed invitation: until
// that person signs up there is no id, so the row carries their e-mail and
// belongs to them the moment they sign in.
//
// Never write a new id/email matching rule in a component: call these helpers.

export const RECORD_ID = /^[a-f0-9]{24}$/i;

export function normEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function isUserId(value) {
  return RECORD_ID.test(String(value || '').trim());
}

export function userIdentity(user) {
  return { id: String(user?.id || ''), email: normEmail(user?.email) };
}

// A row belongs to this person when it carries their account id; a still
// unclaimed row (no id, `pending-…`, or an e-mail stored where the id belongs)
// belongs to them when that key is their e-mail. A row already claimed by
// another account is never matched by e-mail.
export function rowBelongsToUser(row, identity) {
  if (!row || !identity?.id) return false;
  const uid = String(row.user_id || '').trim();
  if (uid && uid === identity.id) return true;
  const mail = identity.email;
  if (!mail) return false;
  if (isUserId(uid)) return false;
  if (normEmail(uid) === mail) return true;
  if (normEmail(row.email) === mail) return true;
  if (!uid && !row.email && normEmail(row.contact_info) === mail) return true;
  return false;
}

export function collectMyRows(rows, identity) {
  const seen = new Set();
  const out = [];
  for (const row of rows || []) {
    if (!row?.id || seen.has(row.id)) continue;
    if (!rowBelongsToUser(row, identity)) continue;
    seen.add(row.id);
    out.push(row);
  }
  return out;
}

export function pickMyMember(rows, identity) {
  const mine = collectMyRows(rows, identity);
  if (!mine.length) return null;
  return mine.find((row) => row.user_id === identity.id) || mine[0];
}

// The person a row points at, as a stable key: their account id when known.
export function personKey(row) {
  const uid = String(row?.user_id || '').trim();
  if (isUserId(uid)) return uid;
  return normEmail(row?.email) || uid || String(row?.id || '');
}