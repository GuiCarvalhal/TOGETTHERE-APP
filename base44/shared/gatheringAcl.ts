// Shared ACL helpers for TOGETTHERE gathering functions.
// Denormalized role/ownership fields let RLS enforce access without cross-entity lookups.
//
// Identity follows the app standard (shared/userIdentity.ts): account ids, with
// a still-unclaimed invitation row matched by its e-mail until it is healed.

import {
  collectMyRows,
  myMemberQueries,
  pickMyMember,
  userIdentity,
} from './userIdentity.ts';
import { stampGatheringExpenses } from './expenseVisibility.ts';

export async function getMyMember(base44, gatheringId, userId) {
  const list = await base44.asServiceRole.entities.Member.filter({ gathering_id: gatheringId, user_id: userId });
  return list && list[0] ? list[0] : null;
}

export function allMemberUserIds(members) {
  return (members || []).map((m) => m.user_id).filter(Boolean);
}

export function participantUserIds(members) {
  return (members || [])
    .filter((m) => m.role === 'owner' || m.role === 'admin' || m.role === 'member')
    .map((m) => m.user_id)
    .filter(Boolean);
}

// Member ids (not user ids) of participants only (owner/member). Viewers are
// excluded. Used to validate that a new/updated expense payer and every split
// member is a current participant, so a viewer can never be assigned a payer
// or split allocation — defense-in-depth behind the form's participant picker.
export function participantMemberIds(members) {
  return (members || [])
    .filter((m) => m.role === 'owner' || m.role === 'admin' || m.role === 'member')
    .map((m) => m.id);
}

export function gatheringOwnerUserId(gathering, members) {
  if (gathering && gathering.owner_user_id) return gathering.owner_user_id;
  const owner = (members || []).find((m) => m.role === 'owner');
  if (owner && owner.user_id) return owner.user_id;
  return (gathering && gathering.created_by_id) || null;
}

// Match the current user's member record from an already-fetched member list.
// The account id wins; a still-unclaimed invitation row is matched by e-mail
// through the shared identity rule until it is healed.
export function matchMyMember(members, user) {
  if (!user || !user.id) return null;
  return pickMyMember(members || [], userIdentity(user));
}

// Reattach a beta-imported member record to the real app user id and store the
// canonical email. Idempotent — no-op when already healed.
export async function healMember(base44, member, user) {
  if (!member || !user || !user.id) return member;
  const email = (user.email || '').trim().toLowerCase();
  const alreadyHealed = member.user_id === user.id && (!email || (member.email || '').toLowerCase() === email);
  if (alreadyHealed) return member;
  const updates = { user_id: user.id };
  if (email) updates.email = email;
  // Carry the person's face onto the row as it is healed: avatar surfaces read
  // Member rows directly, so a beta-imported row without the photo shows
  // initials while the profile shows the picture.
  if (user.photo) updates.photo = user.photo;
  await base44.asServiceRole.entities.Member.update(member.id, updates);
  return { ...member, ...updates };
}

// Resolve ALL of the current user's member records across every gathering,
// self-healing rows that still carry an e-mail where the account id belongs.
// Returns the user's member records and the gathering ids that were healed.
export async function resolveMyMembers(base44, user) {
  if (!user || !user.id) return { members: [], healedGatheringIds: [] };
  const identity = userIdentity(user);
  const svc = base44.asServiceRole.entities;

  const found = [];
  for (const query of myMemberQueries(identity)) {
    found.push(...((await svc.Member.filter(query)) || []));
  }
  // A row that stored the address in another case only shows up in a scan.
  if (identity.email && !found.length) {
    found.push(...((await svc.Member.list('-created_date', 500)) || []));
  }

  const members = collectMyRows(found, identity);
  const healedGatheringIds = [];
  const toHeal = members.filter((m) => m.user_id !== identity.id);
  if (toHeal.length) {
    await svc.Member.bulkUpdate(
      toHeal.map((m) => ({ id: m.id, user_id: identity.id, ...(identity.email ? { email: identity.email } : {}) }))
    );
    for (const m of toHeal) {
      m.user_id = identity.id;
      if (identity.email) m.email = identity.email;
      if (m.gathering_id) healedGatheringIds.push(m.gathering_id);
    }
  }
  // Keep the per-gathering copies of this person's face in step with the global
  // profile. Member rows are read directly by avatar surfaces, so a row that
  // never received the photo (beta import, a membership created before the
  // photo existed) shows initials there while the profile shows the picture.
  // Only rows that actually differ are written, so a settled database writes
  // nothing and this repairs itself the next time the person opens the app.
  if (user.photo) {
    const stale = members.filter((m) => m.photo !== user.photo);
    if (stale.length) {
      await svc.Member.bulkUpdate(stale.map((m) => ({ id: m.id, photo: user.photo }))).catch(() => {});
      for (const m of stale) m.photo = user.photo;
    }
  }
  return { members, healedGatheringIds };
}

// Recompute and apply member_user_ids / participant_user_ids across a gathering's
// children + the gathering itself. Also heals owner_user_id on the gathering and
// member records. Use after any membership/role change or member self-heal.
export async function syncChildArrays(base44, gatheringId) {
  const members = await base44.asServiceRole.entities.Member.filter({ gathering_id: gatheringId });
  const all = allMemberUserIds(members);
  const parts = participantUserIds(members);
  const owner = (members || []).find((m) => m.role === 'owner') || null;
  const ownerUid = (owner && owner.user_id) || null;
  await Promise.all([
    base44.asServiceRole.entities.Gathering.updateMany({ id: gatheringId }, { $set: { member_user_ids: all, participant_user_ids: parts, ...(ownerUid ? { owner_user_id: ownerUid } : {}) } }),
    base44.asServiceRole.entities.JourneyItem.updateMany({ gathering_id: gatheringId }, { $set: { member_user_ids: all } }),
    base44.asServiceRole.entities.Expense.updateMany({ gathering_id: gatheringId }, { $set: { participant_user_ids: parts } }),
    base44.asServiceRole.entities.ExpenseSplit.updateMany({ gathering_id: gatheringId }, { $set: { participant_user_ids: parts } }),
    ...(ownerUid ? [base44.asServiceRole.entities.Member.updateMany({ gathering_id: gatheringId }, { $set: { owner_user_id: ownerUid } })] : []),
  ]);
  // Expense visibility follows membership and roles: an admin who was just
  // promoted starts seeing the money, somebody who left stops seeing it.
  await stampGatheringExpenses(base44, gatheringId);
  return { all, parts, members, ownerUid };
}

export function resolvePayerUid(members, payerMemberId, fallback) {
  const payer = (members || []).find((m) => m.id === payerMemberId);
  return (payer && payer.user_id) || fallback;
}

// Overlay the authoritative User display name + photo onto member records so
// member displays reflect the global profile WITHOUT syncing Member records on
// own-profile save. The User entity's display_name is the editable universal
// name (full_name is a read-only built-in); photo is global. Falls back to the
// stored Member fields when a User record can't be resolved (legacy/beta rows).
// Safe to call with an empty list. One batched User.filter per call.
export async function overlayUserDisplay(base44, members) {
  const list = members || [];
  const uids = list.map((m) => m && m.user_id).filter(Boolean);
  if (!uids.length) return list;
  let users = [];
  try {
    const res = await base44.asServiceRole.entities.User.filter({ id: { $in: uids } });
    users = Array.isArray(res) ? res : (res && res.items) || [];
  } catch { /* ignore — fall back to Member names */ }
  const byId = new Map();
  for (const u of users) if (u && u.id) byId.set(u.id, u);
  return list.map((m) => {
    const u = byId.get(m.user_id);
    if (!u) return m;
    const name = u.display_name || u.full_name;
    return {
      ...m,
      full_name: name || m.full_name,
      photo: u.photo || m.photo,
    };
  });
}

// A trip's splits must add up to the expense they belong to: every balance,
// every "who owes whom" line and every settle-up leg is derived from them, so a
// table that overshoots (or falls short of) the amount makes those views
// contradict each other — the balances stop summing to zero and the settle-up
// matcher silently drops the leftover. ONE cent is the only difference the write
// path tolerates (a rounding residue of a split that was computed correctly);
// anything bigger is refused, never silently rewritten, because the person
// filling the form is the one who knows how the money was divided.
export const SPLIT_TOLERANCE_CENTS = 1;

// Cents by which the split table misses the expense amount (0 when it matches).
export function splitsGapCents(splits, amount) {
  const sumCents = (splits || []).reduce((a, s) => a + Math.round((Number(s.amount) || 0) * 100), 0);
  return Math.round((Number(amount) || 0) * 100) - sumCents;
}

// True when the split table does not add up to the amount beyond that cent.
export function splitsMismatch(splits, amount) {
  return Math.abs(splitsGapCents(splits, amount)) > SPLIT_TOLERANCE_CENTS;
}

// Closes a rounding residue of at most one cent on the largest row, so the
// ledger sums to exactly zero. A bigger difference is left untouched for the
// caller's guard to refuse.
export function normalizeSplitAmounts(splits, amount) {
  const list = (splits || []).map((s) => ({ ...s, amount: Math.round((Number(s.amount) || 0) * 100) / 100 }));
  const gapCents = splitsGapCents(list, amount);
  if (!list.length || gapCents === 0 || Math.abs(gapCents) > SPLIT_TOLERANCE_CENTS) return list;
  let biggest = 0;
  list.forEach((s, i) => { if (Math.abs(s.amount) > Math.abs(list[biggest].amount)) biggest = i; });
  list[biggest].amount = Math.round((list[biggest].amount * 100 + gapCents)) / 100;
  return list;
}

export function buildSplitRecords({ expenseId, gatheringId, splits, ownerUid, payerUid, parts }) {
  return (splits || []).map((s) => ({
    expense_id: expenseId,
    gathering_id: gatheringId,
    member_id: s.member_id,
    amount: Number(s.amount) || 0,
    share: Number(s.share) || 0,
    owner_user_id: ownerUid,
    payer_user_id: payerUid,
    participant_user_ids: parts,
  }));
}