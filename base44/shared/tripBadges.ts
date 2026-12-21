// English badge labels for the closing e-mail and the memories PDF.
//
// The real catalog lives in src/lib/achievements/badges.js: it is client-side
// and translated, so a server-rendered document cannot read it. This is the
// same ladder expressed with plain English labels, used ONLY to name a badge in
// a document. Counters come from computeAchievementStatsBatch, so the numbers
// can never disagree with the awards shelf in the app.
const TOPICS = [
  { id: 'explorer', label: 'Explorer', stat: 'daysActive', tiers: [1, 7, 30, 90, 180, 365] },
  { id: 'gatherings', label: 'Gatherings', stat: 'gatherings', tiers: [1, 3, 5, 10, 25, 50] },
  { id: 'companions', label: 'Travel companions', stat: 'companions', tiers: [1, 3, 5, 10, 25, 50] },
  { id: 'organizer', label: 'Organizer', stat: 'organizer', tiers: [1, 2, 5, 10] },
  { id: 'captain', label: 'Group captain', stat: 'captain', tiers: [1, 3, 10] },
  { id: 'planner', label: 'Route planner', stat: 'segments', tiers: [1, 5, 15, 40, 100] },
  { id: 'jetsetter', label: 'Frequent flyer', stat: 'flights', tiers: [1, 3, 10, 25] },
  { id: 'stays', label: 'Slow traveller', stat: 'stays', tiers: [1, 3, 10] },
  { id: 'destinations', label: 'Destinations', stat: 'destinations', tiers: [1, 3, 5, 10, 20] },
  { id: 'accountant', label: 'Trip accountant', stat: 'expenses', tiers: [1, 10, 50, 150] },
  { id: 'currencies', label: 'Currency collector', stat: 'currencies', tiers: [2, 3, 5] },
  { id: 'mailboxes', label: 'Inbox automation', stat: 'mailboxes', tiers: [1, 2] },
  { id: 'imports', label: 'Auto filer', stat: 'imports', tiers: [1, 10, 50] },
  { id: 'storyteller', label: 'Storyteller', stat: 'notes', tiers: [1, 10, 30] },
  { id: 'helper', label: 'Team player', stat: 'activity', tiers: [1, 10, 50, 200] },
  { id: 'family', label: 'Family circle', stat: 'familySize', tiers: [2, 4, 6] },
  { id: 'profile', label: 'Full profile', stat: 'profile', tiers: [1, 2, 3, 4] },
];

const LEVELS = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Legend'];

// What a person has collected across every trip, not just this one.
export function badgeSummary(stats = {}) {
  let total = 0;
  let count = 0;
  const top = [];
  for (const topic of TOPICS) {
    const current = Math.max(0, Number(stats?.[topic.stat]) || 0);
    let reached = 0;
    topic.tiers.forEach((target, index) => {
      total += 1;
      if (current >= target) {
        count += 1;
        reached = index + 1;
      }
    });
    if (reached) {
      top.push({ label: topic.label, level: reached, levelName: LEVELS[reached - 1] || 'Bronze' });
    }
  }
  top.sort((a, b) => b.level - a.level);
  return {
    count,
    total,
    top: top.slice(0, 3),
    labels: top.slice(0, 3).map((b) => b.label),
    line: top.length
      ? `${count} badges · ${top.slice(0, 3).map((b) => `${b.label} (${b.levelName})`).join(', ')}`
      : 'No badges yet',
  };
}

export const emptyBadgeSummary = () => badgeSummary({});