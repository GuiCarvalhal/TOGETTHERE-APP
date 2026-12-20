import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  isSystemAdmin, loadUsageRows, aggregateUsage, safeTimeZone, windowDays, buildInsightPrompt,
} from '../../shared/systemAdmin.ts';

// The app-architect analysis: one model call over the same usage aggregate the
// dashboard shows, saved as an AdminInsight so the owner can reopen it later
// without paying for another call.
const INSIGHT_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    health: { type: 'string', enum: ['healthy', 'watch', 'at_risk'] },
    recommendations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          area: { type: 'string', enum: ['navigation', 'onboarding', 'engagement', 'retention', 'performance', 'features', 'copy', 'data'] },
          why: { type: 'string' },
          action: { type: 'string' },
          impact: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
        required: ['title', 'area', 'why', 'action', 'impact'],
      },
    },
    remove: { type: 'array', items: { type: 'string' } },
    experiments: { type: 'array', items: { type: 'string' } },
  },
  required: ['summary', 'health', 'recommendations'],
};

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isSystemAdmin(user)) return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const days = windowDays(body?.days);
    const tz = safeTimeZone(body?.tz);

    const { rows } = await loadUsageRows(base44.asServiceRole.entities, days);
    const stats = aggregateUsage(rows, { days, tz });
    if (!stats.totals.pageViews) {
      return Response.json({ insight: null, reason: 'no_data' });
    }

    const answer = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: buildInsightPrompt(stats, days),
      response_json_schema: INSIGHT_SCHEMA,
    });

    const insight = await base44.asServiceRole.entities.AdminInsight.create({
      generated_at: new Date().toISOString(),
      period_days: days,
      timezone: tz,
      summary: String(answer?.summary || ''),
      health: answer?.health || 'watch',
      recommendations: Array.isArray(answer?.recommendations) ? answer.recommendations : [],
      remove: Array.isArray(answer?.remove) ? answer.remove : [],
      experiments: Array.isArray(answer?.experiments) ? answer.experiments : [],
      model: 'automatic',
      totals_snapshot: stats.totals,
    });

    return Response.json({ insight });
  } catch (error: any) {
    return Response.json({ error: error.message || 'Could not generate the analysis' }, { status: 500 });
  }
}