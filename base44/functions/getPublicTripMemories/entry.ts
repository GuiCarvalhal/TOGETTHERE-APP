// The public face of a trip album.
//
// The memories PDF lives in public storage, but a shared link should carry the
// app's own domain: this returns what the album page needs to open it, and
// nothing else about the trip. Only a gathering that has already been closed
// once (so a PDF exists) answers.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const gatheringId = body.gathering_id;
    if (!gatheringId) return Response.json({ error: 'gathering_id is required' }, { status: 400 });

    const gathering = await base44.asServiceRole.entities
      .Gathering.get(gatheringId)
      .catch(() => null);
    if (!gathering || !gathering.closing_summary_pdf_url) {
      return Response.json({ error: 'not_found' }, { status: 404 });
    }

    return Response.json({
      name: gathering.name || '',
      cover_image: gathering.cover_image || '',
      closed_at: gathering.closed_at || '',
      pdf_url: gathering.closing_summary_pdf_url,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}