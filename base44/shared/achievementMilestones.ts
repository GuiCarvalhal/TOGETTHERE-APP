// The unlock ladder, server side. This is the RULE half of the badge catalog:
// topic id + the stat it reads + the ascending thresholds. It mirrors
// BADGE_TOPICS in src/lib/achievements/badges.js, which owns the labels and
// icons, because the client cannot import backend modules.
//
// Keep the two lists in step: a tier added on one side and not the other means
// a badge that shows on the shelf but is never announced, or the reverse.
export const MILESTONE_TOPICS = [
  { id: 'explorer', stat: 'daysActive', tiers: [1, 7, 30, 90, 180, 365] },
  { id: 'gatherings', stat: 'gatherings', tiers: [1, 3, 5, 10, 25, 50] },
  { id: 'companions', stat: 'companions', tiers: [1, 3, 5, 10, 25, 50] },
  { id: 'organizer', stat: 'organizer', tiers: [1, 2, 5, 10] },
  { id: 'captain', stat: 'captain', tiers: [1, 3, 10] },
  { id: 'planner', stat: 'segments', tiers: [1, 5, 15, 40, 100] },
  { id: 'jetsetter', stat: 'flights', tiers: [1, 3, 10, 25] },
  { id: 'stays', stat: 'stays', tiers: [1, 3, 10] },
  { id: 'destinations', stat: 'destinations', tiers: [1, 3, 5, 10, 20] },
  { id: 'accountant', stat: 'expenses', tiers: [1, 10, 50, 150] },
  { id: 'currencies', stat: 'currencies', tiers: [2, 3, 5] },
  { id: 'mailboxes', stat: 'mailboxes', tiers: [1, 2] },
  { id: 'imports', stat: 'imports', tiers: [1, 10, 50] },
  { id: 'storyteller', stat: 'notes', tiers: [1, 10, 30] },
  { id: 'helper', stat: 'activity', tiers: [1, 10, 50, 200] },
  { id: 'family', stat: 'familySize', tiers: [2, 4, 6] },
  { id: 'profile', stat: 'profile', tiers: [1, 2, 3, 4] },
];

// Every badge key the user has earned, as "topic.tier" — the same ids the
// client renders, so a key stored here matches a badge on the shelf.
export function unlockedMilestoneKeys(stats = {}) {
  const keys = [];
  for (const topic of MILESTONE_TOPICS) {
    const current = Math.max(0, Number(stats[topic.stat]) || 0);
    for (const target of topic.tiers) {
      if (current >= target) keys.push(`${topic.id}.${target}`);
    }
  }
  return keys;
}