import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { buildSourcePreview, enrichWithOEmbed } from '../../shared/inspirationSource.ts';

// Instant preview for the "Add inspiration" sheet: parse a pasted link (or a
// few words) and, for YouTube/TikTok, ask the platform's public oEmbed endpoint
// for its real title, author and thumbnail. Read-only: nothing is stored, so
// the sheet can preview as the reader types and retry freely.
export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const preview = buildSourcePreview({
      url: body?.url,
      text: body?.text,
      notes: body?.notes,
      title: body?.title,
      place: body?.place,
    });
    const enriched = await enrichWithOEmbed(preview);
    return Response.json({ preview: enriched });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}