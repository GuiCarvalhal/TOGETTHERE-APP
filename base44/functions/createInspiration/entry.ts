import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { secrets } from 'base44:runtime';
import { findDuplicate, titlesMatch, sourceLabelForUrl } from '../../shared/inspiration.ts';
import { buildSourcePreview, enrichWithOEmbed, PLATFORM_LABEL } from '../../shared/inspirationSource.ts';
import { searchText, cityFromComponents } from '../../shared/googlePlaces.ts';
import { getMyMember, matchMyMember, allMemberUserIds, gatheringOwnerUserId } from '../../shared/gatheringAcl.ts';

// Adds one idea to a gathering's Inspiration Inbox from a social post, a web
// link, pasted text, a note or a picked Google Place. Parsing/dedupe decisions
// live in shared/inspirationSource.ts + shared/inspiration.ts; this wrapper
// authenticates, enriches the link (oEmbed, best effort), resolves a place
// (guarded, so a wrong match is never attached) and writes.
export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const gatheringId = body?.gathering_id;
    if (!gatheringId) return Response.json({ error: 'gathering_id is required' }, { status: 400 });

    const members = await base44.asServiceRole.entities.Member.filter({ gathering_id: gatheringId });
    const me = (await getMyMember(base44, gatheringId, user.id)) ||
      matchMyMember(members, { id: user.id, email: user.email });
    if (!me) return Response.json({ error: 'not_a_member' }, { status: 403 });
    if (me.role === 'viewer') return Response.json({ error: 'viewers_cannot_add' }, { status: 403 });

    const preview = await enrichWithOEmbed(buildSourcePreview({
      url: body?.url, text: body?.text, notes: body?.notes,
      place: body?.place, title: body?.title,
    }));

    // Explicit, honest failures — the sheet shows the matching message instead
    // of a silent no-op.
    if (preview.error === 'empty') return Response.json({ error: 'nothing_to_parse' }, { status: 422 });
    if (preview.error === 'invalid_url') return Response.json({ error: 'invalid_url' }, { status: 422 });
    if (preview.status === 'failed' || !preview.title) {
      return Response.json({ error: 'nothing_to_parse', status: 'failed' }, { status: 422 });
    }

    let title = preview.title;
    let location = preview.location;

    // Best-effort place resolution: gives the card coordinates and the day
    // ordering a real distance to work with. The match is only accepted when
    // its name actually relates to the idea, so a vague sentence never ends up
    // pinned to an unrelated restaurant.
    const key = secrets.get('GOOGLEMAPS_TOGETTHERE');
    if (!location && key) {
      try {
        const places = await searchText(key, preview.title, undefined,
          'places.id,places.displayName,places.formattedAddress,places.location,places.addressComponents');
        const p = places[0];
        const name = p?.displayName?.text || '';
        if (p?.id && name && (titlesMatch(preview.title, name) || titlesMatch(name, preview.title))) {
          const country = (p.addressComponents || []).find((c) => (c.types || []).includes('country'))?.shortText || '';
          title = name;
          location = {
            place_id: p.id,
            name,
            address: p.formattedAddress || '',
            lat: p.location?.latitude ?? null,
            lng: p.location?.longitude ?? null,
            country,
            city: cityFromComponents(p.addressComponents),
          };
        }
      } catch {
        // A provider miss keeps the honest "needs review" state below.
      }
    }

    const existing = await base44.asServiceRole.entities.InspirationItem.filter({ gathering_id: gatheringId });

    // Merge: the reader chose "join with the existing idea" on the duplicate
    // card. Notes/thumbnail fill the gaps, votes are never touched.
    if (body?.merge_into) {
      const target = existing.find((it) => it.id === body.merge_into);
      if (!target) return Response.json({ error: 'not_found' }, { status: 404 });
      const mergedNotes = [target.notes, preview.notes].filter(Boolean).join('\n').trim();
      const mergedThumb = target.source_meta?.thumbnail || preview.thumbnail || '';
      const updated = await base44.asServiceRole.entities.InspirationItem.update(target.id, {
        notes: mergedNotes || undefined,
        source_meta: {
          ...(target.source_meta || {}),
          ...(mergedThumb ? { thumbnail: mergedThumb } : {}),
        },
      });
      return Response.json({ merged: true, item: updated || target });
    }

    const duplicate = findDuplicate({ ...preview, title, location }, existing);
    if (duplicate && !body?.allow_duplicate) {
      return Response.json({ duplicate: true, item: duplicate, preview });
    }

    const gathering = await base44.asServiceRole.entities.Gathering.get(gatheringId);
    const thumbnail = preview.thumbnail || (typeof body?.photo === 'string' ? body.photo : '');
    const label = sourceLabelForUrl(preview.source_url) || PLATFORM_LABEL[preview.platform] || '';

    // Created with the CALLER's client so created_by_id is the real person:
    // "Mine" and the creator-only delete both depend on it. The RLS create rule
    // accepts it because member_user_ids carries the caller.
    const created = await base44.entities.InspirationItem.create({
      gathering_id: gatheringId,
      owner_user_id: gatheringOwnerUserId(gathering, members),
      member_user_ids: allMemberUserIds(members),
      source: preview.source_kind,
      source_url: preview.source_url,
      canonical_url: preview.canonical_url,
      source_label: label,
      source_platform: preview.platform,
      source_meta: {
        title: title,
        author: preview.author || '',
        thumbnail,
        caption: preview.caption || '',
        media_type: preview.media_type,
      },
      title,
      type: preview.type,
      tags: preview.tags,
      notes: preview.notes,
      confidence: preview.confidence,
      status: location ? 'parsed' : 'needs_review',
      location: location || undefined,
      extracted_cost: preview.cost || '',
      extracted_date: preview.date_hint || undefined,
      vote_up_user_ids: [],
      vote_down_user_ids: [],
    });

    return Response.json({ item: created, preview });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}