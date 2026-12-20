import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { secrets } from 'base44:runtime';
import { notifyGatheringMembers, isOneSignalConfigured } from '../../shared/onesignal.ts';
import { resolveTimezoneId } from '../../shared/googlePlaces.ts';

// Scheduled journey reminders. Finds journey items starting within the next
// `window_hours` (default 24) that haven't been reminded yet, notifies the
// gathering's eligible members, and stamps reminder_sent_at to avoid duplicates.
//
// Invoked by the "Journey reminders" workflow every 6 hours with no arguments,
// which covers every gathering in one run. A single `gathering_id` may still be
// passed to scope the run to one gathering.
const DEFAULT_WINDOW_HOURS = 24;

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    // Workflow-only routine: it pushes to other people's phones, so it runs as
    // the workflow's admin creator and never for a regular app user.
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    if (!isOneSignalConfigured()) return Response.json({ error: 'Push notifications are not configured' }, { status: 503 });

    const windowMs = (Number(body.window_hours) || DEFAULT_WINDOW_HOURS) * 3600 * 1000;
    const now = Date.now();
    const horizon = now + windowMs;

    const query = body.gathering_id ? { gathering_id: body.gathering_id } : {};
    const items = await base44.asServiceRole.entities.JourneyItem.filter(query);
    const upcoming = (items || []).filter((it) => {
      if (it.is_deleted) return false;
      if (!it.start_datetime) return false;
      const t = new Date(it.start_datetime).getTime();
      if (t < now || t > horizon) return false;
      if (it.reminder_sent_at && new Date(it.reminder_sent_at).getTime() > now - windowMs) return false;
      return true;
    });

    // Group by gathering so the gathering is read once per run.
    const groups = new Map();
    for (const it of upcoming) {
      if (!it.gathering_id) continue;
      if (!groups.has(it.gathering_id)) groups.set(it.gathering_id, []);
      groups.get(it.gathering_id).push(it);
    }

    const origin = req.headers.get('origin') || '';
    const mapsKey = secrets.get('GOOGLEMAPS_TOGETTHERE');
    let sent = 0;
    let reminded = 0;
    const errors = [];

    for (const [gatheringId, groupItems] of groups) {
      const gathering = await base44.asServiceRole.entities.Gathering.get(gatheringId).catch(() => null);
      if (!gathering || gathering.is_deleted) continue;

      // Each item renders in ITS OWN timezone, which is what the traveller
      // needs; the gathering's destination timezone is only a last resort and
      // is resolved at most once per gathering per run.
      let fallbackTz = null;
      let fallbackResolved = false;
      const route = `/gathering/${gatheringId}/journey`;

      for (const it of groupItems) {
        const itemTz = it.to_place?.tz || it.place?.tz || it.from_place?.tz || null;
        if (!itemTz && !fallbackResolved) {
          fallbackResolved = true;
          const destPlace = ((gathering.destinations || [])[0] || '').trim();
          fallbackTz = destPlace && mapsKey ? await resolveTimezoneId(mapsKey, destPlace) : null;
        }
        const tz = itemTz || fallbackTz;

        const when = new Date(it.start_datetime);
        const time = tz
          ? when.toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: tz, timeZoneName: 'short' })
          : when.toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });

        const result = await notifyGatheringMembers(base44, {
          gatheringId,
          category: 'reminders',
          excludeUserIds: it.owner_id ? [it.owner_id] : [],
          heading: 'Upcoming journey segment',
          message: `"${it.title}" starts soon — ${time}.`,
          data: { gathering_id: gatheringId, route, kind: 'journey_reminder' },
          url: origin ? origin + route : undefined,
          dedupKey: `reminder:${it.id}`,
        });

        reminded += 1;
        if (result.ok) {
          if (result.sent > 0) sent += result.sent;
          // Only stamp once the send succeeded (or had no recipients/deduped) so
          // an invalid REST key never looks like a delivered reminder.
          await base44.asServiceRole.entities.JourneyItem.update(it.id, { reminder_sent_at: new Date().toISOString() });
        } else {
          errors.push({ id: it.id, title: it.title, error: result.error || 'send failed' });
        }
      }
    }

    if (errors.length && sent === 0) {
      return Response.json({ error: `Push delivery failed: ${errors[0].error}`, details: errors }, { status: 502 });
    }
    return Response.json({ ok: true, reminded, sent, errors: errors.length ? errors : undefined });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}