import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { normEmail } from '../../shared/userIdentity.ts';

// Confirming a settle-up leg is the RECEIVER's job: the person who is owed the
// money marks that it arrived. Nobody confirms on their behalf — not the payer,
// not another manager — so the check always comes from the side that actually
// sees the money land.
//
// Called with { gathering_id, from_unit_key, from_member_ids, from_label,
// to_unit_key, to_member_ids, to_label, amount, currency, confirm }.
// confirm: false undoes it (the receiver marked it by mistake).
export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const gatheringId = String(body.gathering_id || '');
    const fromKey = String(body.from_unit_key || '');
    const toKey = String(body.to_unit_key || '');
    const toMemberIds = Array.isArray(body.to_member_ids) ? body.to_member_ids.filter(Boolean) : [];
    if (!gatheringId || !fromKey || !toKey || !toMemberIds.length) {
      return Response.json(
        { error: 'gathering_id, from_unit_key, to_unit_key and to_member_ids are required' },
        { status: 400 },
      );
    }

    const svc = base44.asServiceRole.entities;
    const members = await svc.Member.filter({ gathering_id: gatheringId });
    const rows = Array.isArray(members) ? members : (members?.items || []);

    // The caller must BE the receiver: at least one of their own member rows has
    // to be part of the unit the money is owed to.
    const myEmail = normEmail(user.email);
    const mine = rows.filter((m) => (m.user_id && m.user_id === user.id) || (myEmail && normEmail(m.email) === myEmail));
    if (!mine.some((m) => toMemberIds.includes(m.id))) {
      return Response.json({ error: 'Only the person receiving the payment can confirm it' }, { status: 403 });
    }

    const pairKey = `${fromKey}->${toKey}`;
    const existing = await svc.SettlementPayment.filter({ gathering_id: gatheringId, pair_key: pairKey });
    const found = Array.isArray(existing) ? existing : (existing?.items || []);

    if (body.confirm === false) {
      for (const row of found) await svc.SettlementPayment.delete(row.id);
      return Response.json({ confirmed: false });
    }

    // Read-ACL stamp: every member of the gathering may see the confirmations of
    // its own trip, exactly like the other gathering-scoped entities.
    const acl = [...new Set(rows.flatMap((m) => [m.user_id, normEmail(m.email)]).filter(Boolean))];
    const payload = {
      gathering_id: gatheringId,
      pair_key: pairKey,
      from_unit_key: fromKey,
      from_member_ids: Array.isArray(body.from_member_ids) ? body.from_member_ids.filter(Boolean) : [],
      from_label: String(body.from_label || ''),
      to_unit_key: toKey,
      to_member_ids: toMemberIds,
      to_label: String(body.to_label || ''),
      amount: Number(body.amount || 0),
      currency: String(body.currency || 'USD'),
      confirmed_at: new Date().toISOString(),
      confirmed_by_user_id: user.id,
      confirmed_by_name: user.full_name || user.email || '',
      member_user_ids: acl,
    };
    const saved = found.length
      ? await svc.SettlementPayment.update(found[0].id, payload)
      : await svc.SettlementPayment.create(payload);

    return Response.json({ confirmed: true, payment: saved });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}