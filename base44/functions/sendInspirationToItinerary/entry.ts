import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { secrets } from 'base44:runtime';
import { buildJourneyPayloadFromInspiration } from '../../shared/inspiration.ts';
import { getMyMember, matchMyMember } from '../../shared/gatheringAcl.ts';
import { createJourneyItemCanonical, JourneyItemError } from '../../shared/journeyItemPersist.ts';

// Files an idea into the itinerary. It goes through the SAME canonical create
// the journey form uses, so the resulting segment is identical to a hand-typed
// one (contract, ACL, place photo, activity, notifications).
export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const itemId = body?.item_id;
    if (!itemId) return Response.json({ error: 'item_id is required' }, { status: 400 });

    const idea = await base44.asServiceRole.entities.InspirationItem
      .get(itemId).catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    if (!idea) return Response.json({ error: 'not_found' }, { status: 404 });

    const members = await base44.asServiceRole.entities.Member.filter({ gathering_id: idea.gathering_id });
    const me = (await getMyMember(base44, idea.gathering_id, user.id)) ||
      matchMyMember(members, { id: user.id, email: user.email });
    if (!me) return Response.json({ error: 'not_a_member' }, { status: 403 });
    if (me.role === 'viewer') return Response.json({ error: 'viewers_cannot_add' }, { status: 403 });

    if (idea.status === 'filed' && idea.filed_item_id) {
      return Response.json({ error: 'already_filed', item: idea }, { status: 409 });
    }

    const payload = buildJourneyPayloadFromInspiration(idea, {
      type: body?.type,
      startDatetime: body?.start_datetime,
      endDatetime: body?.end_datetime,
    });

    const journeyItem = await createJourneyItemCanonical(base44, {
      gatheringId: idea.gathering_id,
      actorUserId: user.id,
      actorName: user.full_name || '',
      actorEmail: user.email || '',
      payload,
      origin: req.headers.get('origin') || '',
      mapsKey: secrets.get('GOOGLEMAPS_TOGETTHERE'),
    });

    const filedDay = typeof body?.day === 'string' ? body.day : '';
    await base44.asServiceRole.entities.InspirationItem.update(idea.id, {
      status: 'filed',
      filed_item_id: journeyItem.id,
      filed_day: filedDay,
    });

    return Response.json({
      item: journeyItem,
      inspiration: { ...idea, status: 'filed', filed_item_id: journeyItem.id, filed_day: filedDay },
    });
  } catch (error) {
    const status = error instanceof JourneyItemError ? error.status : 500;
    return Response.json(
      { error: error.message, ...(error?.missing?.length ? { missing: error.missing } : {}) },
      { status },
    );
  }
}