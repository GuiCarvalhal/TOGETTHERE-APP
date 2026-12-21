import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { getMyMember } from '../../shared/gatheringAcl.ts';

const WHITELIST = ['name', 'cover_image', 'whatsapp_url', 'music_url', 'start_date', 'end_date', 'destinations', 'destination_places', 'description', 'status', 'vote_deadline', 'closed_at', 'settled_at'];
const STATUSES = ['planning', 'active', 'completed'];

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const { gathering_id, fields } = body;
    if (!gathering_id || !fields || typeof fields !== 'object') {
      return Response.json({ error: 'gathering_id and fields required' }, { status: 400 });
    }
    const me = await getMyMember(base44, gathering_id, user.id);
    // Settings are shared trip configuration: the owner and the admins they
    // appointed. Deleting the gathering stays owner-only (deleteGathering).
    if (!me || (me.role !== 'owner' && me.role !== 'admin')) {
      return Response.json({ error: 'Only the gathering owner or an admin can edit settings' }, { status: 403 });
    }
    const allowed = {};
    for (const k of WHITELIST) {
      if (k in fields) allowed[k] = fields[k];
    }
    if (allowed.status && !STATUSES.includes(allowed.status)) {
      return Response.json({ error: 'Invalid status' }, { status: 400 });
    }
    if (allowed.destinations && !Array.isArray(allowed.destinations)) {
      return Response.json({ error: 'destinations must be an array' }, { status: 400 });
    }
    if (allowed.destination_places && !Array.isArray(allowed.destination_places)) {
      return Response.json({ error: 'destination_places must be an array' }, { status: 400 });
    }
    // The two ritual fields are dates: a malformed value would silently make the
    // voting deadline and the closed-trip marker unreadable, so refuse it here.
    for (const k of ['vote_deadline', 'closed_at', 'settled_at']) {
      if (allowed[k] && isNaN(Date.parse(allowed[k]))) {
        return Response.json({ error: `Invalid ${k}` }, { status: 400 });
      }
    }
    const updated = await base44.asServiceRole.entities.Gathering.update(gathering_id, allowed);
    return Response.json({ gathering: updated });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}