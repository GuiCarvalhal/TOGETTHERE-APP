import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { healUserIdentities } from '../../shared/userIdentity.ts';
import { isSystemAdmin } from '../../shared/systemAdmin.ts';

// One-off (and repeatable) repair of the identity fields: rewrites every member
// row, gathering ACL array and friend mark so a person is referenced by their
// account id instead of their e-mail. Idempotent — a second run changes nothing.
//
// Owner-only: it rewrites records across every account, so it is gated exactly
// like the admin control room.
export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin' && !isSystemAdmin(user)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }
    const result = await healUserIdentities(base44);
    return Response.json({ ok: true, ...result });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}