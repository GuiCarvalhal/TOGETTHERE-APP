import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  isSystemAdmin, loadUsageRows, aggregateUsage, safeTimeZone, windowDays,
} from '../../shared/systemAdmin.ts';

// Usage report for the System Administrator area.
//
// The caller must be the owner account (checked here, never on the client), and
// the reads run with the service role only because the owner is looking at rows
// written by everybody else — the response is aggregated: no raw row, no message
// content, only counts per screen, per person and per day.
export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isSystemAdmin(user)) return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const days = windowDays(body?.days);
    const tz = safeTimeZone(body?.tz);

    const { rows, truncated } = await loadUsageRows(base44.asServiceRole.entities, days);
    const stats = aggregateUsage(rows, { days, tz });
    stats.truncated = truncated;

    const insightPage = await base44.asServiceRole.entities.AdminInsight.list({
      sort: '-generated_at',
      limit: 1,
    });
    const insight = insightPage?.items?.[0] || null;

    return Response.json({ stats, insight });
  } catch (error: any) {
    return Response.json({ error: error.message || 'Could not load usage' }, { status: 500 });
  }
}