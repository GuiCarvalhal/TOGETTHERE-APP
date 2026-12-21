// People the current user has shared a gathering with before, resolved to their
// stable app account. Used by the "Add members" surface so a host can add
// previous travel companions without sending an invite link.
//
// A candidate must be a REAL app user: member rows whose user_id is a pending
// placeholder ("pending-<timestamp>", created by the legacy manual add flow) are
// not accounts and are dropped. Beta-imported rows that stored an email address
// instead of an account id are resolved to the account that owns that address,
// so those companions still appear. Resolving the User record also gives us the
// current global display name and photo, so the list never shows a stale
// per-gathering name.

import { resolveMyMembers } from './gatheringAcl.ts';
import { resolveFriendContacts } from './friends.ts';

const MAX_CONTACTS = 400;

export function firstNameOf(name, fallback) {
  const base = (name || fallback || '').trim();
  if (!base) return '';
  return base.split(/\s+/)[0];
}

function normalizeEmail(value) {
  return (value || '').trim().toLowerCase();
}

function isStableUserId(uid) {
  const v = (uid || '').trim();
  if (!v) return false;
  if (v.startsWith('pending-')) return false;
  if (v.includes('@')) return false;
  return true;
}

export const MAX_SHARED_GATHERING_NAMES = 3;

// Resolve account records for a set of ids and a set of addresses in one pass.
async function loadUsers(base44, uids, emails) {
  const queries = [];
  if (uids.length) queries.push(base44.asServiceRole.entities.User.filter({ id: { $in: uids } }));
  if (emails.length) queries.push(base44.asServiceRole.entities.User.filter({ email: { $in: emails } }));
  if (!queries.length) return [];
  const results = await Promise.all(queries.map((q) => q.catch(() => [])));
  const out = [];
  for (const res of results) {
    const list = Array.isArray(res) ? res : (res && res.items) || [];
    out.push(...list);
  }
  return out;
}

// Deduplicated candidates: one row per person account. `myEmail` lets the
// requester's own email-linked rows (beta imports stored the address in
// user_id) be recognised and excluded. With `includeSharedGatherings`, each row
// also carries up to `MAX_SHARED_GATHERING_NAMES` names of the gatherings the
// two of you have in common (for the "Shared gatherings: X, Y" context line).
export async function resolvePastContacts(base44, userId, { includeSharedGatherings = false, myEmail = '' } = {}) {
  if (!userId) return [];
  const me = normalizeEmail(myEmail);

  // My own memberships across EVERY gathering, including beta rows that only
  // carry my email in user_id / contact_info — resolveMyMembers heals those to
  // my account id, so history reachable only through an email-linked membership
  // is included instead of being invisible.
  const { members: myRows } = await resolveMyMembers(base44, { id: userId, email: me });
  const gatheringIds = [...new Set((myRows || []).map((m) => m.gathering_id).filter(Boolean))];
  if (!gatheringIds.length) return [];

  const rowsByGathering = await Promise.all(
    gatheringIds.map((gid) =>
      base44.asServiceRole.entities.Member.filter({ gathering_id: gid }).catch(() => [])
    )
  );

  // One entry per person, keyed by account id — or by email for legacy rows that
  // stored an address instead of an account id (resolved to an account below).
  const byKey = new Map();
  const gidsByKey = new Map();
  rowsByGathering.forEach((rows, i) => {
    const gid = gatheringIds[i];
    for (const m of rows || []) {
      // Viewers never took part in the gathering, so they never traveled with you.
      if (m.role === 'viewer') continue;
      const raw = (m.user_id || '').trim();
      const email = normalizeEmail(m.email) || (raw.includes('@') ? normalizeEmail(raw) : '');
      if (raw === userId) continue;               // me, by account id
      if (email && me && email === me) continue;  // me, through an email-linked row
      const stable = isStableUserId(raw);
      const key = stable ? raw : (email ? `email:${email}` : '');
      if (!key) continue;
      const prev = byKey.get(key);
      if (!prev || (m.created_date || '') > (prev.created_date || '')) {
        byKey.set(key, {
          uid: stable ? raw : '',
          email,
          created_date: m.created_date || '',
          full_name: m.full_name || '',
          photo: m.photo || '',
        });
      }
      if (!gidsByKey.has(key)) gidsByKey.set(key, new Set());
      gidsByKey.get(key).add(gid);
    }
  });
  if (!byKey.size) return [];

  const uids = [...byKey.values()].map((v) => v.uid).filter(Boolean).slice(0, MAX_CONTACTS);
  const emails = [...new Set([...byKey.values()].map((v) => v.email).filter(Boolean))].slice(0, MAX_CONTACTS);
  const users = await loadUsers(base44, uids, emails);
  const userById = new Map();
  const userByEmail = new Map();
  for (const u of users) {
    if (!u || !u.id) continue;
    userById.set(u.id, u);
    const e = normalizeEmail(u.email);
    if (e) userByEmail.set(e, u);
  }

  // One contact per account: the same person reached through two rows (account
  // id and email) collapses into a single entry with their gatherings merged.
  const contacts = new Map();
  for (const [key, row] of byKey) {
    const account = row.uid ? userById.get(row.uid) : (row.email ? userByEmail.get(row.email) : null);
    // Accounts that no longer resolve to a User record are inactive/deleted
    // users: they are excluded rather than rendered as nameless rows.
    if (!account || account.id === userId) continue;
    const gids = gidsByKey.get(key) || new Set();
    const existing = contacts.get(account.id);
    if (existing) {
      for (const g of gids) existing.gids.add(g);
      continue;
    }
    const name = (account.display_name || account.full_name || row.full_name || '').trim();
    contacts.set(account.id, {
      user_id: account.id,
      full_name: name,
      first_name: firstNameOf(name, (account.email || row.email || '').split('@')[0]),
      photo: account.photo || row.photo || '',
      email: normalizeEmail(account.email) || row.email,
      gids: new Set(gids),
    });
  }
  if (!contacts.size) return [];

  // Optional: resolve the shared gatherings' display names for the context line.
  const nameByGid = new Map();
  if (includeSharedGatherings) {
    const allGids = [...new Set([...contacts.values()].flatMap((c) => [...c.gids]))];
    if (allGids.length) {
      try {
        const gRes = await base44.asServiceRole.entities.Gathering.filter({ id: { $in: allGids } });
        const gatherings = Array.isArray(gRes) ? gRes : (gRes && gRes.items) || [];
        for (const g of gatherings || []) {
          if (g && g.id && g.name) nameByGid.set(g.id, g.name);
        }
      } catch {
        /* names are decorative — the row still renders without the context line */
      }
    }
  }

  return [...contacts.values()].map(({ gids, ...contact }) => {
    if (!includeSharedGatherings) return contact;
    const names = [...gids]
      .map((gid) => nameByGid.get(gid))
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));
    return { ...contact, shared_gathering_names: names.slice(0, MAX_SHARED_GATHERING_NAMES) };
  });
}

// Who may add a past companion: exactly the roles that can share this
// gathering's invite links (owner, admin, member). Viewers never can. Kept in
// one place so the candidates endpoint and the add endpoint cannot disagree.
export function canAddPastMembers(role) {
  return role === 'owner' || role === 'admin' || role === 'member';
}

// Idempotent add: re-reads current membership, skips anyone already present (by
// account id OR email, which covers legacy rows), then collapses any duplicate
// rows a concurrent add may have created for the same account.
export async function addPastMembersToGathering(base44, { gatheringId, actorUserId, actorEmail, ownerUid, userIds }) {
  const requested = [...new Set((userIds || []).filter(isStableUserId))].slice(0, 25);
  if (!requested.length) return { added: [], skipped: 0, failed: [] };

  // The allowed set is exactly the actor's FRIENDS — the same set the candidates
  // endpoint returns — so a person shown in the list can never come back as
  // "not a contact" when tapped, and nobody outside the friend list can be added
  // through this path.
  const [contacts, currentMembers] = await Promise.all([
    resolveFriendContacts(base44, actorUserId),
    base44.asServiceRole.entities.Member.filter({ gathering_id: gatheringId }).catch(() => []),
  ]);

  const contactById = new Map((contacts || []).map((c) => [c.user_id, c]));
  const usedUids = new Set((currentMembers || []).map((m) => (m.user_id || '').trim()));
  const usedEmails = new Set((currentMembers || []).map((m) => normalizeEmail(m.email)).filter(Boolean));

  const added = [];
  const failed = [];
  let skipped = 0;

  for (const uid of requested) {
    const contact = contactById.get(uid);
    if (!contact) {
      failed.push({ user_id: uid, name: '', reason: 'not_a_contact' });
      continue;
    }
    if (usedUids.has(uid) || (contact.email && usedEmails.has(contact.email))) {
      skipped += 1;
      continue;
    }
    await base44.asServiceRole.entities.Member.create({
      gathering_id: gatheringId,
      user_id: uid,
      role: 'member',
      full_name: contact.full_name || contact.first_name || 'Traveler',
      email: contact.email || undefined,
      photo: contact.photo || undefined,
      owner_user_id: ownerUid || null,
    });
    usedUids.add(uid);
    if (contact.email) usedEmails.add(contact.email);
    added.push({ user_id: uid, full_name: contact.full_name || contact.first_name });
  }

  await collapseDuplicates(base44, gatheringId);
  return { added, skipped, failed };
}

// Two hosts adding the same person at the same second would otherwise leave two
// rows for one account. Keep the earliest row per account and delete the rest.
async function collapseDuplicates(base44, gatheringId) {
  const rows = await base44.asServiceRole.entities.Member.filter({ gathering_id: gatheringId }).catch(() => []);
  const byUid = new Map();
  for (const m of rows || []) {
    const uid = (m.user_id || '').trim();
    if (!isStableUserId(uid)) continue;
    const prev = byUid.get(uid);
    if (!prev) { byUid.set(uid, [m]); continue; }
    prev.push(m);
  }
  const extras = [];
  for (const list of byUid.values()) {
    if (list.length < 2) continue;
    list.sort((a, b) => (a.created_date || '').localeCompare(b.created_date || ''));
    extras.push(...list.slice(1));
  }
  if (extras.length) await base44.asServiceRole.entities.Member.deleteMany({ id: { $in: extras.map((m) => m.id) } });
}