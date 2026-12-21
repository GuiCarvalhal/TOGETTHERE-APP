// ═══════════════════════════════════════════════════════════════════════════
// USER IDENTITY — the app standard. Read this before touching any user field.
//
// ONE identity: the account id (`user.id`). Every field that names a person
// stores that id — Member.user_id, Gathering.owner_user_id, member_user_ids,
// participant_user_ids, target_user_keys, Friend.friend_user_id,
// payer_user_id / owner_user_id on expenses and splits, and so on.
//
// E-mail is contact information. It is NEVER an identity.
//
// The ONE exception: somebody invited before they had an account. Until they
// sign up there is no id to store, so their key is their e-mail (or a
// `pending-…` placeholder). `healMemberRows` swaps that key for the real id the
// first time they appear, and `healUserIdentities` does it for the whole
// database. After that a row is keyed by id, full stop.
//
// Never write a new id/email matching rule: call the helpers below. Duplicated
// rules are exactly what made one person count as two in balances, member
// lists and friend comparisons.
// ═══════════════════════════════════════════════════════════════════════════

export const RECORD_ID = /^[a-f0-9]{24}$/i;
export const PARTICIPANT_ROLES = ['owner', 'admin', 'member'];

export function normEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function isUserId(value: unknown): boolean {
  return RECORD_ID.test(String(value || '').trim());
}

// A key that is not an account id: an e-mail, or a `pending-…` placeholder.
export function isPendingKey(value: unknown): boolean {
  const v = String(value || '').trim();
  return Boolean(v) && !isUserId(v);
}

export function asArray(res: any): any[] {
  return Array.isArray(res) ? res : (res && res.items) || [];
}

// The identity of the signed-in account: id plus the e-mail used only to claim
// a still-unclaimed invitation row.
export function userIdentity(user: any): { id: string; email: string } {
  return { id: String(user?.id || ''), email: normEmail(user?.email) };
}

// ── The one membership rule ────────────────────────────────────────────────
// A row belongs to this person when it carries their account id. A row that is
// still unclaimed (no id, a `pending-…` key, or a beta import that stored the
// e-mail in user_id) belongs to them when that key is their e-mail. A row
// already claimed by another account is never matched by e-mail.
export function rowBelongsToUser(row: any, identity: { id: string; email: string }): boolean {
  if (!row || !identity?.id) return false;
  const uid = String(row.user_id || '').trim();
  if (uid && uid === identity.id) return true;
  const mail = identity.email;
  if (!mail) return false;
  if (isUserId(uid)) return false;
  if (normEmail(uid) === mail) return true;
  if (normEmail(row.email) === mail) return true;
  // Beta rows that carried neither an id nor an e-mail, only a contact string.
  if (!uid && !row.email && normEmail(row.contact_info) === mail) return true;
  return false;
}

// The queries that find this person's rows: their id, plus the two legacy shapes
// an unclaimed invitation can take. Use with collectMyRows, never alone.
export function myMemberQueries(identity: { id: string; email: string }): any[] {
  const queries: any[] = [{ user_id: identity.id }];
  if (identity.email) {
    queries.push({ user_id: identity.email });
    queries.push({ email: identity.email });
  }
  return queries;
}

export function collectMyRows(rows: any[], identity: { id: string; email: string }): any[] {
  const seen = new Set<string>();
  const out: any[] = [];
  for (const row of rows || []) {
    if (!row?.id || seen.has(row.id)) continue;
    if (!rowBelongsToUser(row, identity)) continue;
    seen.add(row.id);
    out.push(row);
  }
  return out;
}

// The person's row inside one gathering. The id-keyed row always wins over a
// leftover e-mail-keyed duplicate of the same person.
export function pickMyMember(rows: any[], identity: { id: string; email: string }): any | null {
  const mine = collectMyRows(rows, identity);
  if (!mine.length) return null;
  return mine.find((row) => row.user_id === identity.id) || mine[0];
}

// The keys written into an ACL array for a real account: the id, nothing else.
export function aclKeys(identity: { id: string; email: string }): string[] {
  return identity.id ? [identity.id] : [];
}

// Does a record's read-ACL array include this person? The id decides; the e-mail
// only matches a key that is still an unclaimed invitation.
export function aclIncludesUser(keys: unknown, identity: { id: string; email: string }): boolean {
  const list = Array.isArray(keys) ? keys : [];
  if (!identity?.id) return false;
  if (list.includes(identity.id)) return true;
  if (!identity.email) return false;
  return list.some((key) => !isUserId(key) && normEmail(key) === identity.email);
}

// ── Migration helpers (used by healUserIdentities) ─────────────────────────
export async function resolveUserIdsByEmail(base44: any, emails: string[]): Promise<Map<string, string>> {
  const wanted = [...new Set((emails || []).map(normEmail).filter(Boolean))];
  const byEmail = new Map<string, string>();
  if (!wanted.length) return byEmail;
  const users = asArray(await base44.asServiceRole.entities.User.filter({ email: { $in: wanted } }));
  for (const account of users) {
    const mail = normEmail(account?.email);
    if (mail && account?.id) byEmail.set(mail, account.id);
  }
  return byEmail;
}

// What a member row's user_id must be: the account id when the person has an
// account, otherwise their e-mail (the key that lets them claim the row later).
export function canonicalUserIdFor(row: any, idByEmail: Map<string, string>): string {
  const uid = String(row?.user_id || '').trim();
  if (isUserId(uid)) return uid;
  const mail = normEmail(row?.email) || normEmail(uid);
  if (!mail) return uid;
  return idByEmail.get(mail) || mail;
}

// Which fields carry identity, per entity. Arrays are the denormalized read
// ACLs; scalars are the owner/payer/target of a record.
const IDENTITY_ARRAYS: Record<string, string[]> = {
  Gathering: ['member_user_ids', 'participant_user_ids'],
  JourneyItem: ['member_user_ids', 'attendee_user_ids'],
  Expense: ['participant_user_ids'],
  ExpenseSplit: ['participant_user_ids'],
  Activity: ['participant_user_ids'],
  Task: ['member_user_ids'],
  InspirationItem: ['member_user_ids'],
  ReservationImport: ['target_user_keys'],
  JourneyInboxItem: ['target_user_keys'],
  InboxConnection: ['target_user_keys'],
  FinancialConnection: ['target_user_keys'],
  FinancialTransaction: ['target_user_keys'],
  PassportCountry: ['target_user_keys'],
};

const IDENTITY_SCALARS: Record<string, string[]> = {
  Gathering: ['owner_user_id'],
  Member: ['user_id', 'owner_user_id'],
  JourneyItem: ['owner_user_id', 'owner_id'],
  Expense: ['owner_user_id', 'payer_user_id'],
  ExpenseSplit: ['owner_user_id', 'payer_user_id'],
  Friend: ['friend_user_id'],
  ReservationImport: ['target_user_id'],
  JourneyInboxItem: ['owner_user_id'],
  InboxConnection: ['target_user_id'],
  FinancialConnection: ['target_user_id'],
  FinancialTransaction: ['owner_user_id'],
};

// Rewrite every identity field to the account id. It REMAPS the keys that are
// already there instead of recomputing access, so nobody gains or loses a
// permission — only the shape of the key changes. Idempotent.
export async function healUserIdentities(base44: any): Promise<any> {
  const svc = base44.asServiceRole.entities;
  const users = asArray(await svc.User.list('-created_date', 5000));
  const idByEmail = new Map<string, string>();
  for (const account of users) {
    const mail = normEmail(account?.email);
    if (mail && account?.id) idByEmail.set(mail, account.id);
  }

  // 1. Memberships: an e-mail stored where the account id belongs becomes the id.
  //    `keyRemap` remembers every rename so the ACL arrays below follow along,
  //    including a `pending-…` invitation that has no account yet.
  const members = asArray(await svc.Member.list('-created_date', 5000));
  const keyRemap = new Map<string, string>();
  const memberUpdates = [];
  for (const row of members) {
    const before = String(row.user_id || '').trim();
    const nextUid = canonicalUserIdFor(row, idByEmail);
    const nextEmail = normEmail(row.email);
    const needsUid = Boolean(nextUid) && nextUid !== before;
    const needsEmail = Boolean(nextEmail) && nextEmail !== row.email;
    if (!needsUid && !needsEmail) continue;
    if (needsUid && before) keyRemap.set(before, nextUid);
    memberUpdates.push({
      id: row.id,
      ...(needsUid ? { user_id: nextUid } : {}),
      ...(needsEmail ? { email: nextEmail } : {}),
    });
  }
  for (let i = 0; i < memberUpdates.length; i += 200) {
    await svc.Member.bulkUpdate(memberUpdates.slice(i, i + 200));
  }

  const remapKey = (value: unknown): string => {
    const v = String(value || '').trim();
    if (!v || isUserId(v)) return v;
    return idByEmail.get(normEmail(v)) || keyRemap.get(v) || v;
  };

  // 2. Every other record that names a person.
  const report: Record<string, number> = { members_updated: memberUpdates.length };
  const entities = new Set([...Object.keys(IDENTITY_ARRAYS), ...Object.keys(IDENTITY_SCALARS)]);
  entities.delete('Member');
  for (const entity of entities) {
    const arrays = IDENTITY_ARRAYS[entity] || [];
    const scalars = IDENTITY_SCALARS[entity] || [];
    let rows = [];
    try {
      rows = asArray(await svc[entity].list('-created_date', 5000));
    } catch {
      continue;
    }
    const updates = [];
    for (const row of rows) {
      const patch: Record<string, any> = {};
      for (const field of arrays) {
        const current = Array.isArray(row[field]) ? row[field] : null;
        if (!current || !current.length) continue;
        const next = [...new Set(current.map(remapKey).filter(Boolean))];
        if (JSON.stringify(next) !== JSON.stringify(current)) patch[field] = next;
      }
      for (const field of scalars) {
        const current = String(row[field] || '').trim();
        if (!current) continue;
        const next = remapKey(current);
        if (next && next !== row[field]) patch[field] = next;
      }
      if (Object.keys(patch).length) updates.push({ id: row.id, ...patch });
    }
    for (let i = 0; i < updates.length; i += 200) {
      await svc[entity].bulkUpdate(updates.slice(i, i + 200));
    }
    report[`${entity.toLowerCase()}_updated`] = updates.length;
  }

  return { ok: true, ...report };
}