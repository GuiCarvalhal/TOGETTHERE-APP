// WHO MAY SEE ONE EXPENSE (and its splits).
//
// The rule: an expense belongs to the people it involves — whoever paid it and
// whoever carries a share of it. The gathering's OWNER and ADMINS see every
// expense, because that is the responsibility they were given when they were
// invited (a member who should not see the money is simply not an admin).
// A viewer never sees expenses at all.
//
// RLS cannot join to the Member entity, so the two sets are stamped on the row
// itself: `involved_user_ids` and `manager_user_ids`. Both carry account ids,
// plus the e-mail of a row that is still an unclaimed invitation, so a person
// sees their own expense the moment they sign up. Every path that writes an
// expense stamps them, and syncChildArrays re-stamps the whole gathering
// whenever somebody joins, leaves or changes role.

import { normEmail } from './userIdentity.ts';

const MANAGER_ROLES = ['owner', 'admin'];

function keysOf(member: any): string[] {
  const keys: string[] = [];
  const uid = String(member?.user_id || '').trim();
  if (uid) keys.push(uid);
  const mail = normEmail(member?.email);
  if (mail) keys.push(mail);
  return keys;
}

// Owner + admins of the gathering: the only people who see everything.
export function managerKeys(gathering: any, members: any[]): string[] {
  const keys = new Set<string>();
  for (const m of members || []) {
    if (!MANAGER_ROLES.includes(m?.role)) continue;
    keysOf(m).forEach((k) => keys.add(k));
  }
  const owner = String(gathering?.owner_user_id || '').trim();
  if (owner) keys.add(owner);
  return [...keys];
}

// Payer + every person carrying a share of this expense.
export function involvedKeys(payerUserId: string, splitMemberIds: string[], members: any[]): string[] {
  const keys = new Set<string>();
  const payer = String(payerUserId || '').trim();
  if (payer) keys.add(payer);
  const byId = new Map((members || []).map((m: any) => [m.id, m]));
  for (const id of splitMemberIds || []) {
    const row: any = byId.get(id);
    if (!row) continue;
    keysOf(row).forEach((k) => keys.add(k));
  }
  return [...keys];
}

// Re-stamp every expense and split of a gathering. Called after any membership
// or role change: an admin who was just promoted starts seeing the money, and a
// member who left stops seeing it.
export async function stampGatheringExpenses(base44: any, gatheringId: string) {
  const svc = base44.asServiceRole.entities;
  const [gatheringRes, membersRes, expensesRes, splitsRes] = await Promise.all([
    svc.Gathering.get(gatheringId),
    svc.Member.filter({ gathering_id: gatheringId }),
    svc.Expense.filter({ gathering_id: gatheringId }),
    svc.ExpenseSplit.filter({ gathering_id: gatheringId }),
  ]);
  const list = (res: any) => (Array.isArray(res) ? res : res?.items || []);
  const gathering = gatheringRes;
  const members = list(membersRes);
  const expenses = list(expensesRes);
  const splits = list(splitsRes);

  const managers = managerKeys(gathering, members);

  const splitMemberIdsByExpense: Record<string, string[]> = {};
  for (const s of splits) {
    if (!s?.expense_id) continue;
    (splitMemberIdsByExpense[s.expense_id] = splitMemberIdsByExpense[s.expense_id] || []).push(s.member_id);
  }

  const involvedByExpense: Record<string, string[]> = {};
  const expenseUpdates = expenses.map((e: any) => {
    const involved = involvedKeys(e.payer_user_id, splitMemberIdsByExpense[e.id] || [], members);
    involvedByExpense[e.id] = involved;
    return { id: e.id, involved_user_ids: involved, manager_user_ids: managers };
  });

  // A split carries the SAME involved set as its expense: everyone the expense
  // involves sees how it was divided, nobody else sees the row at all.
  const splitUpdates = splits.map((s: any) => ({
    id: s.id,
    involved_user_ids: involvedByExpense[s.expense_id] || involvedKeys(s.payer_user_id, [s.member_id], members),
    manager_user_ids: managers,
  }));

  if (expenseUpdates.length) await svc.Expense.bulkUpdate(expenseUpdates);
  if (splitUpdates.length) await svc.ExpenseSplit.bulkUpdate(splitUpdates);
  return { expenses: expenseUpdates.length, splits: splitUpdates.length };
}