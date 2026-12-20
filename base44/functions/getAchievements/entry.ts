import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { computeAchievementStats } from '../../shared/achievementStats.ts';

// Achievement stats for the signed-in user. Returns COUNTS ONLY — the badge
// catalog and every label live in the client, so this function stays a cheap,
// cacheable aggregation and the copy follows the app language.
//
// Everything is scoped to the caller: their memberships, the gatherings those
// memberships point at, and their own rows (notes, imports, mailboxes). Service
// role is used only to read across the gatherings the user already belongs to,
// never to widen the audience of the response.
export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const stats = await computeAchievementStats(base44.asServiceRole.entities, user);
    return Response.json({ stats });
  } catch (error: any) {
    return Response.json({ error: error.message || 'Could not compute achievements' }, { status: 500 });
  }
}