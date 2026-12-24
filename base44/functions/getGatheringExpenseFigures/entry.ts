import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

// The numbers behind the balance page, for ANY participant of a gathering.
//
// Balances and the settle-up plan have to be identical for everyone — a person
// cannot be shown owing 400 to one member and 100 to another — but a member may
// only read the expenses they are involved in. So the trip's whole ledger is
// handed over here as FIGURES ONLY: who paid, how much, and how it was split.
// No title, place, receipt, note or photo ever leaves this function, and the
// client keeps listing only the expenses the person is allowed to see.
const PARTICIPANT_ROLES = ['owner', 'admin', 'member'];

const asArray = (res) => (Array.isArray(res) ? res : (res?.items || []));
const round2 = (n) => Math.round(Number(n || 0) * 100) / 100;

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const gatheringId = body?.gathering_id;
    if (!gatheringId) return Response.json({ error: 'gathering_id is required' }, { status: 400 });

    const svc = base44.asServiceRole.entities;
    const rows = asArray(await svc.Member.filter({ gathering_id: gatheringId }));
    const email = String(user.email || '').toLowerCase();
    const mine = rows.filter(
      (r) => r.user_id === user.id || (r.email && String(r.email).toLowerCase() === email)
    );
    // Viewers are not part of the money: they never see balances or the plan.
    if (!mine.some((r) => PARTICIPANT_ROLES.includes(r.role))) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    const [expenses, splits] = await Promise.all([
      svc.Expense.filter({ gathering_id: gatheringId }),
      svc.ExpenseSplit.filter({ gathering_id: gatheringId }),
    ]);

    // Soft-deleted expenses are out of every balance; their splits are kept in
    // the database for a restore, so they are filtered out here too.
    const live = asArray(expenses).filter((e) => e && e.is_deleted !== true);
    const liveIds = new Set(live.map((e) => e.id));

    return Response.json({
      expenses: live.map((e) => ({
        id: e.id,
        payer_member_id: e.payer_member_id,
        amount: round2(e.amount),
        currency: e.currency || 'USD',
        display_amount: e.display_amount ?? null,
        display_currency: e.display_currency || null,
      })),
      splits: asArray(splits)
        .filter((s) => s && liveIds.has(s.expense_id))
        .map((s) => ({ expense_id: s.expense_id, member_id: s.member_id, amount: round2(s.amount) })),
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}