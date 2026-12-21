import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { aclIncludesUser, pickMyMember, userIdentity } from '../../shared/userIdentity.ts';
import { involvedKeys, managerKeys } from '../../shared/expenseVisibility.ts';

// Review actions on an imported transaction: ignore, reset, or link it to an
// Expense the user created from it (via the standard expense form).
//
// Linking never creates an expense by itself — it only records the id of an
// expense that already exists and that the user has permission to see.
export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const txId = body.id;
    const action = String(body.action || '').toLowerCase();
    if (!txId) return Response.json({ error: 'id required' }, { status: 400 });

    const tx = await base44.asServiceRole.entities.FinancialTransaction.get(txId);
    if (!tx) return Response.json({ error: 'Transaction not found' }, { status: 404 });

    const identity = userIdentity(user);
    const owned = aclIncludesUser(tx.target_user_keys, identity) || tx.owner_user_id === identity.id;
    if (!owned) return Response.json({ error: 'Not allowed' }, { status: 403 });

    if (action === 'ignore') {
      const updated = await base44.asServiceRole.entities.FinancialTransaction.update(tx.id, {
        review_status: 'ignored',
      });
      return Response.json({ transaction: updated });
    }

    if (action === 'reset') {
      // Unlinking a refund also removes the negative entry it booked, so the
      // balances go back to exactly where they were before the link.
      const booked = await base44.asServiceRole.entities.Expense.filter({ refund_transaction_id: tx.id });
      const bookedRows = Array.isArray(booked) ? booked : (booked?.items || []);
      for (const row of bookedRows) {
        await base44.asServiceRole.entities.ExpenseSplit.deleteMany({ expense_id: row.id });
        await base44.asServiceRole.entities.Expense.delete(row.id);
      }

      const suggested = (tx.category_confidence >= 0.7 && tx.category_suggestion && tx.category_suggestion !== 'other')
        || !!tx.gathering_suggestion_id;
      const updated = await base44.asServiceRole.entities.FinancialTransaction.update(tx.id, {
        review_status: suggested ? 'suggested' : 'new',
        linked_expense_id: '',
        linked_gathering_id: '',
        linked_at: undefined,
        linked_by_user_id: undefined,
      });
      return Response.json({ transaction: updated });
    }

    if (action === 'link') {
      const expenseId = body.expense_id;
      const gatheringId = body.gathering_id;
      if (!expenseId || !gatheringId) {
        return Response.json({ error: 'expense_id and gathering_id required', reason: 'missing_link' }, { status: 400 });
      }

      const members = await base44.asServiceRole.entities.Member.filter({ gathering_id: gatheringId });
      const me = pickMyMember(members || [], identity);
      if (!me || me.role === 'viewer') {
        return Response.json({ error: 'Only participants can link expenses', reason: 'not_participant' }, { status: 403 });
      }

      const expense = await base44.asServiceRole.entities.Expense.get(expenseId);
      if (!expense || expense.gathering_id !== gatheringId) {
        return Response.json({ error: 'Expense not found in this gathering', reason: 'expense_not_found' }, { status: 404 });
      }

      // A refund is money coming back, so it never becomes a cost of its own: it
      // is booked as a NEGATIVE entry in the same gathering that mirrors the
      // original expense's shares. Every balance then drops by the refunded
      // amount — the payer's credit and each participant's share alike.
      let refundExpense = null;
      let refundError = '';
      if (tx.direction === 'credit') {
        try {
          refundExpense = await bookRefund(base44, { tx, expense, gatheringId, members });
        } catch (e) {
          refundError = e?.response?.data?.error || e?.message || String(e);
        }
      }
      if (refundError) {
        // The transaction is NOT marked linked: a refund that could not be
        // booked must stay reviewable instead of silently disappearing.
        return Response.json({ error: 'Could not book the refund entry', reason: 'refund_failed' }, { status: 500 });
      }

      const updated = await base44.asServiceRole.entities.FinancialTransaction.update(tx.id, {
        review_status: 'linked',
        linked_expense_id: expenseId,
        linked_gathering_id: gatheringId,
        linked_at: new Date().toISOString(),
        linked_by_user_id: user.id,
      });
      return Response.json({ transaction: updated, refund_expense: refundExpense });
    }

    return Response.json({ error: 'Unknown action', reason: 'unknown_action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}

// Books the negative entry that gives a refunded amount back to the group. It
// mirrors the linked expense: same payer, same participants, and the same
// proportion per person (the refund is distributed the way the cost was). One
// refund transaction books at most one row, so re-linking never double-counts.
async function bookRefund(base44, { tx, expense, gatheringId, members }) {
  let stage = 'existing';
  try {
    // No options object here: the service-role client takes the query alone, and
    // one refund transaction books at most one row, so the list stays tiny.
    const already = await base44.asServiceRole.entities.Expense.filter({ refund_transaction_id: tx.id });
    const existing = Array.isArray(already) ? already : (already?.items || []);
    if (existing.length) return existing[0];
    return await createRefundEntry(base44, { tx, expense, gatheringId, members, onStage: (s) => { stage = s; } });
  } catch (e) {
    throw new Error(`${stage}: ${e?.response?.status || ''} ${e?.response?.data?.error || e?.message || e}`);
  }
}

async function createRefundEntry(base44, { tx, expense, gatheringId, members, onStage }) {
  onStage('amount');
  const refundAmount = Math.abs(Number(tx.amount) || 0);
  if (!refundAmount) return null;

  onStage('splits');
  const splitsRes = await base44.asServiceRole.entities.ExpenseSplit.filter({ expense_id: expense.id });
  const origSplits = Array.isArray(splitsRes) ? splitsRes : (splitsRes?.items || []);
  const origTotal = Math.abs(Number(expense.amount) || 0);
  const ratio = origTotal > 0 ? refundAmount / origTotal : 0;

  let shares = origSplits
    .filter((s) => s.member_id)
    .map((s) => ({
      member_id: s.member_id,
      share: -Math.abs(Number(s.share) || 0),
      amount: -(Math.round(Math.abs(Number(s.amount) || 0) * ratio * 100) / 100),
    }));

  // Proportional amounts rarely divide evenly: hand the leftover cents to the
  // last share so the refunded splits add up to the refunded amount exactly.
  if (shares.length) {
    const booked = shares.reduce((sum, s) => sum + s.amount, 0);
    const rest = Math.round((-refundAmount - booked) * 100) / 100;
    if (rest) {
      const last = shares[shares.length - 1];
      last.amount = Math.round((last.amount + rest) * 100) / 100;
    }
  }

  if (!shares.length) {
    // Legacy row with no split rows: divide the refund equally among the people
    // the expense was shared with (never viewers, who carry no cost).
    const participants = (members || []).filter((m) => m.role !== 'viewer');
    const shared = new Set(expense.participant_user_ids || []);
    const pool = participants.filter((m) => shared.has(m.user_id));
    const list = pool.length ? pool : participants;
    const each = list.length ? -(Math.round((refundAmount / list.length) * 100) / 100) : 0;
    shares = list.map((m) => ({ member_id: m.id, share: -1, amount: each }));
  }

  // A refund is an expense row like any other, so it carries the same
  // visibility stamp: the payer and the people whose shares it reverses.
  const involved = involvedKeys(expense.payer_user_id, shares.map((s) => s.member_id), members || []);
  const managers = managerKeys({ owner_user_id: expense.owner_user_id }, members || []);

  onStage('create');
  const created = await base44.asServiceRole.entities.Expense.create({
    gathering_id: gatheringId,
    payer_member_id: expense.payer_member_id,
    title: expense.title,
    amount: -refundAmount,
    currency: tx.currency || expense.currency || 'USD',
    split_method: expense.split_method || 'equal',
    category: expense.category || 'other',
    date: tx.date || new Date().toISOString().slice(0, 10),
    settled: false,
    owner_user_id: expense.owner_user_id || '',
    payer_user_id: expense.payer_user_id || '',
    participant_user_ids: expense.participant_user_ids || [],
    involved_user_ids: involved,
    manager_user_ids: managers,
    refund_of_expense_id: expense.id,
    refund_transaction_id: tx.id,
  });

  if (shares.length) {
    onStage('split-create');
    await base44.asServiceRole.entities.ExpenseSplit.bulkCreate(shares.map((s) => ({
      expense_id: created.id,
      gathering_id: gatheringId,
      member_id: s.member_id,
      amount: s.amount,
      share: s.share,
      owner_user_id: expense.owner_user_id || '',
      payer_user_id: expense.payer_user_id || '',
      participant_user_ids: expense.participant_user_ids || [],
      involved_user_ids: involved,
      manager_user_ids: managers,
    })));
  }

  return created;
}