import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { nextVoteState } from '../../shared/inspiration.ts';
import { getMyMember, matchMyMember } from '../../shared/gatheringAcl.ts';

// One keep/pass vote on an idea. The state transition (toggle-safe, never both
// arrays) is pure and lives in shared/inspiration.ts; this wrapper only checks
// that the caller is a participant of the idea's gathering.
export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const itemId = body?.item_id;
    const vote = ['up', 'down', 'none'].includes(body?.vote) ? body.vote : 'none';
    if (!itemId) return Response.json({ error: 'item_id is required' }, { status: 400 });

    const item = await base44.asServiceRole.entities.InspirationItem
      .get(itemId).catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    if (!item) return Response.json({ error: 'not_found' }, { status: 404 });

    const members = await base44.asServiceRole.entities.Member.filter({ gathering_id: item.gathering_id });
    const me = (await getMyMember(base44, item.gathering_id, user.id)) ||
      matchMyMember(members, { id: user.id, email: user.email });
    if (!me) return Response.json({ error: 'not_a_member' }, { status: 403 });
    if (me.role === 'viewer') return Response.json({ error: 'viewers_cannot_vote' }, { status: 403 });

    const next = nextVoteState(item, user.id, vote);
    await base44.asServiceRole.entities.InspirationItem.update(item.id, {
      vote_up_user_ids: next.vote_up_user_ids,
      vote_down_user_ids: next.vote_down_user_ids,
    });

    return Response.json({
      vote_up_user_ids: next.vote_up_user_ids,
      vote_down_user_ids: next.vote_down_user_ids,
      applied: next.applied,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}