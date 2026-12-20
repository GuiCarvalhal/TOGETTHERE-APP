import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { computeAchievementStats } from '../../shared/achievementStats.ts';
import { unlockedMilestoneKeys } from '../../shared/achievementMilestones.ts';
import { sendToUsers, isOneSignalConfigured } from '../../shared/onesignal.ts';

// Weekly achievement check, run by the "Achievement milestones" workflow.
// For each traveller it compares the badges they have earned now against the
// ones already announced (stored on their account), and pushes ONCE per new
// batch — never per badge — with a link to the awards shelf.
//
// Only users who are actually on a trip are considered: a brand new empty
// account has nothing worth announcing, and the "1 day active" badge alone is
// noise, not a reason to come back.
const BATCH = 60;
const AWARDS_ROUTE = '/account/passport-awards';

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    // Workflow-only: it pushes to other people's phones.
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const dryRun = body.dry_run === true;
    if (!isOneSignalConfigured()) return Response.json({ error: 'Push notifications are not configured' }, { status: 503 });

    const svc = base44.asServiceRole.entities;
    // Newest accounts first: they unlock their first badges, which is where the
    // notification is worth the most, and the cap keeps a weekly run cheap.
    const users = await svc.User.list('-created_date', BATCH).catch(() => []);

    let checked = 0;
    let notified = 0;
    let seeded = 0;
    let empty = 0;
    const pending = [];
    const failures = [];

    for (const account of users || []) {
      if (!account?.id) continue;
      checked += 1;

      let stats;
      try {
        stats = await computeAchievementStats(svc, account);
      } catch (e) {
        failures.push({ user_id: account.id, error: e.message || 'stats failed' });
        continue;
      }
      // No trip yet: nothing worth announcing, and the "1 day active" badge
      // alone is noise rather than a reason to come back.
      if (!stats.gatherings) {
        empty += 1;
        continue;
      }

      const unlocked = unlockedMilestoneKeys(stats);

      // First time this traveller is seen: take the badges they already have as
      // the baseline and announce nothing, so the first run cannot push a
      // backlog of old badges to the whole user base at once. The stored marker
      // is what says "baseline taken" — an empty array cannot, since a missing
      // array field already reads back as [].
      const announced = new Set(account.achievements_notified || []);
      if (!announced.has('baseline')) {
        seeded += 1;
        if (!dryRun) {
          await svc.User.update(account.id, { achievements_notified: [...unlocked, 'baseline'] }).catch(() => null);
        }
        continue;
      }
      const fresh = unlocked.filter((key) => !announced.has(key));
      if (!fresh.length) continue;

      if (dryRun) {
        pending.push({ user_id: account.id, new_badges: fresh.length, sample: fresh.slice(0, 3) });
        continue;
      }

      const result = await sendToUsers({
        externalUserIds: [account.id],
        heading: 'New achievements unlocked',
        message: fresh.length === 1
          ? 'You unlocked a new badge. Tap to see your awards shelf.'
          : `You unlocked ${fresh.length} new badges. Tap to see your awards shelf.`,
        data: { route: AWARDS_ROUTE, kind: 'achievement' },
        dedupKey: `achv:${account.id}:${unlocked.length}`,
      });

      if (result.ok) {
        // Stored only after the send so a failed push is retried next run.
        await svc.User.update(account.id, { achievements_notified: unlocked }).catch(() => null);
        notified += 1;
      } else {
        failures.push({ user_id: account.id, error: result.error || 'send failed' });
      }
    }

    return Response.json({
      ok: true,
      checked,
      notified,
      seeded,
      empty,
      pending: pending.length ? pending : undefined,
      failures: failures.length ? failures : undefined,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}