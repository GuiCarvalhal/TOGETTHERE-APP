import { buildBadgeState } from '@/lib/achievements/badges';

// The friend circle's comparisons, built from getFriendStats. Pure: the payload
// carries counts (and each friend's achievement counters), and the awards number
// comes from the same badge catalog the awards shelf renders, so a friend can
// never "have" awards the shelf would not show.
export const FRIEND_INDICATOR_IDS = ['companion', 'places', 'payer', 'awards'];

const awardsOf = (stats) => (stats ? buildBadgeState(stats).unlockedCount : 0);

export function buildFriendIndicators(payload) {
  const friends = (payload?.friends || []).filter((friend) => friend && friend.full_name);
  if (!friends.length) return [];

  const indicators = [];
  const topBy = (pick) => friends.reduce((best, friend) => (pick(friend) > pick(best) ? friend : best), friends[0]);

  const companion = topBy((friend) => friend.gatherings_together || 0);
  if ((companion.gatherings_together || 0) > 0) {
    indicators.push({ id: 'companion', friend: companion, value: companion.gatherings_together });
  }

  const places = topBy((friend) => friend.shared_places || 0);
  if ((places.shared_places || 0) > 0) {
    indicators.push({ id: 'places', friend: places, value: places.shared_places });
  }

  const payer = topBy((friend) => friend.expenses_paid || 0);
  if ((payer.expenses_paid || 0) > 0) {
    indicators.push({ id: 'payer', friend: payer, value: payer.expenses_paid });
  }

  // Awards are a comparison, not a ranking: the person furthest ahead of you
  // leads, and when nobody is ahead the closest one is shown honestly as behind.
  const myAwards = awardsOf(payload?.me?.stats);
  const ranked = friends
    .map((friend) => ({ friend, awards: awardsOf(friend.stats) }))
    .sort((a, b) => b.awards - a.awards);
  if (ranked.length && ranked[0].awards > 0) {
    const leader = ranked[0];
    indicators.push({
      id: 'awards',
      friend: leader.friend,
      value: leader.awards,
      diff: leader.awards - myAwards,
    });
  }

  return indicators;
}

// Advance the rotation one position per visit, so Home shows a different slice
// of the circle every time it opens. Falls back to a random start when session
// storage is unavailable (private mode, blocked storage).
export function rotateIndicators(indicators, count, storageKey = 'tt-friends-indicator-rotation') {
  if (!indicators.length) return [];
  const take = Math.min(count, indicators.length);
  let start;
  try {
    const next = (Number(window.sessionStorage.getItem(storageKey)) || 0) + 1;
    window.sessionStorage.setItem(storageKey, String(next));
    start = next % indicators.length;
  } catch {
    start = Math.floor(Math.random() * indicators.length);
  }
  return Array.from({ length: take }, (_, index) => indicators[(start + index) % indicators.length]);
}