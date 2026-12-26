import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { getMyMember } from '../../shared/gatheringAcl.ts';

// Links an expense and a journey segment, from EITHER side:
//   A) { gathering_id, expense_id, journey_item_ids }          → the whole list on one expense
//   B) { gathering_id, journey_item_id, expense_ids, linked }  → one segment across expenses
// Linking is metadata only (no amount, split or balance is touched), so any
// participant of the gathering may do it; viewers cannot. Both sides are
// validated against the same gathering, so a crafted request can never join an
// expense to a segment of another trip.
const MAX_IDS = 50;

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const { gathering_id } = body;
    if (!gathering_id) return Response.json({ error: 'gathering_id required' }, { status: 400 });

    const me = await getMyMember(base44, gathering_id, user.id);
    if (!me || me.role === 'viewer') {
      return Response.json({ error: 'Only participants can link expenses to the journey' }, { status: 403 });
    }

    const cleanIds = (list) => [...new Set(
      (Array.isArray(list) ? list : [])
        .filter((v) => typeof v === 'string' && v.trim())
        .slice(0, MAX_IDS),
    )];

    // A) Expense side: replace the segments this expense belongs to.
    if (body.expense_id && Array.isArray(body.journey_item_ids)) {
      const expense = await base44.asServiceRole.entities.Expense
        .get(body.expense_id)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!expense || expense.gathering_id !== gathering_id) {
        return Response.json({ error: 'Expense not found in this gathering' }, { status: 404 });
      }
      const ids = cleanIds(body.journey_item_ids);
      if (ids.length) {
        const items = await base44.asServiceRole.entities.JourneyItem.filter({ gathering_id });
        const valid = new Set((items || []).filter((i) => i.is_deleted !== true).map((i) => i.id));
        if (ids.some((id) => !valid.has(id))) {
          return Response.json({ error: 'One of the segments is not part of this journey' }, { status: 400 });
        }
      }
      await base44.asServiceRole.entities.Expense.update(expense.id, { journey_item_ids: ids });
      return Response.json({ expense_id: expense.id, journey_item_ids: ids });
    }

    // B) Segment side: link (or unlink) ONE segment across expenses.
    const itemId = body.journey_item_id;
    const expenseIds = cleanIds(body.expense_ids);
    if (!itemId || !expenseIds.length) {
      return Response.json({ error: 'journey_item_id and expense_ids required' }, { status: 400 });
    }
    const item = await base44.asServiceRole.entities.JourneyItem
      .get(itemId)
      .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    if (!item || item.gathering_id !== gathering_id || item.is_deleted === true) {
      return Response.json({ error: 'Segment not found in this journey' }, { status: 404 });
    }
    const linked = body.linked !== false;
    const updated = [];
    for (const id of expenseIds) {
      const expense = await base44.asServiceRole.entities.Expense
        .get(id)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!expense || expense.gathering_id !== gathering_id) continue;
      const current = Array.isArray(expense.journey_item_ids) ? expense.journey_item_ids : [];
      const next = linked
        ? [...new Set([...current, itemId])].slice(0, MAX_IDS)
        : current.filter((v) => v !== itemId);
      if (next.length === current.length && next.every((v, i) => v === current[i])) {
        updated.push({ expense_id: id, journey_item_ids: next });
        continue;
      }
      await base44.asServiceRole.entities.Expense.update(id, { journey_item_ids: next });
      updated.push({ expense_id: id, journey_item_ids: next });
    }
    return Response.json({ journey_item_id: itemId, updated });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}