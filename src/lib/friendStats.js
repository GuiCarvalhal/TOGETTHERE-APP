import { buildBadgeState } from '@/lib/achievements/badges';

// The friend circle's comparisons, built from getFriendStats. Pure: the payload
// carries counts (and each friend's achievement counters), and the awards number
// comes from the same badge catalog the awards shelf renders, so a friend can
// never "have" awards the shelf would not show.
//
// Ten comparisons, all derived from real trips — past or happening now — and the
// expenses and stamps inside them. The friends page shows up to ten; Home shows
// a rotating slice of two.
export const FRIEND_INDICATOR_IDS = [
  'companion',
  'daysTogether',
  'places',
  'countries',
  'sharedExpenses',
  'payer',
  'longestTrip',
  'lastTrip',
  'upcoming',
  'awards',
];

const DAY_MS = 86400000;
const awardsOf = (stats) => (stats ? buildBadgeState(stats).unlockedCount : 0);
const daysBetween = (from, to) => Math.max(0, Math.floor((to - from) / DAY_MS));

export function buildFriendIndicators(payload) {
  const friends = (payload?.friends || []).filter((friend) => friend && friend.full_name);
  if (!friends.length) return [];

  // Ties are common (many friends share one trip), so a leader is settled by
  // time actually spent together, then by the expenses you shared.
  const weight = (friend) => (friend.days_together || 0) * 2 + (friend.shared_expenses || 0);
  const topBy = (pick) => friends.reduce((best, friend) => {
    const diff = pick(friend) - pick(best);
    if (diff !== 0) return diff > 0 ? friend : best;
    return weight(friend) > weight(best) ? friend : best;
  }, friends[0]);
  const byId = {};

  const count = (id, pick) => {
    const leader = topBy(pick);
    const value = pick(leader) || 0;
    if (value > 0) byId[id] = { id, friend: leader, value };
  };

  count('companion', (friend) => friend.gatherings_together || 0);
  count('daysTogether', (friend) => friend.days_together || 0);
  count('places', (friend) => friend.shared_places || 0);
  count('countries', (friend) => friend.countries_in_common || 0);
  count('sharedExpenses', (friend) => friend.shared_expenses || 0);
  count('payer', (friend) => friend.expenses_paid || 0);

  const longest = topBy((friend) => friend.longest_trip_days || 0);
  if ((longest.longest_trip_days || 0) > 0) {
    byId.longestTrip = {
      id: 'longestTrip',
      friend: longest,
      value: longest.longest_trip_days,
      detail: longest.longest_trip_name || '',
    };
  }

  // Most recent trip together: the one whose last day is closest to today.
  const recent = friends
    .filter((friend) => friend.last_trip_at)
    .sort((a, b) => Date.parse(b.last_trip_at) - Date.parse(a.last_trip_at))[0];
  if (recent) {
    byId.lastTrip = {
      id: 'lastTrip',
      friend: recent,
      value: daysBetween(Date.parse(recent.last_trip_at), Date.now()),
      detail: recent.last_trip_name || '',
    };
  }

  // Next trip together: the soonest one still to come (or happening right now).
  const upcoming = friends
    .filter((friend) => friend.next_trip_at)
    .sort((a, b) => Date.parse(a.next_trip_at) - Date.parse(b.next_trip_at))[0];
  if (upcoming) {
    byId.upcoming = {
      id: 'upcoming',
      friend: upcoming,
      value: daysBetween(Date.now(), Date.parse(upcoming.next_trip_at)),
      ongoing: Boolean(upcoming.next_trip_ongoing),
      detail: upcoming.next_trip_name || '',
    };
  }

  // Awards are a comparison, not a ranking: the person furthest ahead of you
  // leads, and when nobody is ahead the closest one is shown honestly as behind.
  const myAwards = awardsOf(payload?.me?.stats);
  const ranked = friends
    .map((friend) => ({ friend, awards: awardsOf(friend.stats) }))
    .sort((a, b) => b.awards - a.awards);
  if (ranked.length && ranked[0].awards > 0) {
    const leader = ranked[0];
    byId.awards = {
      id: 'awards',
      friend: leader.friend,
      value: leader.awards,
      diff: leader.awards - myAwards,
    };
  }

  return FRIEND_INDICATOR_IDS.map((id) => byId[id]).filter(Boolean);
}

// A random slice of the circle per visit: Home never opens on the same
// comparisons twice in a row, and over a few visits every one of them shows up.
// The previous visit's picks are remembered (locally, so a new tab or session
// keeps the variety) and skipped while there is anything else left to show.
// Prefers different people when it takes more than one, so the lines never read
// as the same comparison twice.
export function rotateIndicators(indicators, count, storageKey = 'tt-friends-indicator-rotation') {
  if (!indicators.length) return [];
  const take = Math.min(count, indicators.length);

  let store = null;
  let previous = [];
  try {
    store = window.localStorage;
    const raw = store.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) previous = parsed;
    }
  } catch {
    store = null;
  }

  const unseen = indicators.filter((item) => !previous.includes(item.id));
  const pool = unseen.length >= take ? unseen : indicators;
  const shuffled = pool
    .map((item) => ({ item, order: Math.random() }))
    .sort((a, b) => a.order - b.order)
    .map((entry) => entry.item);

  const picked = [];
  for (const candidate of shuffled) {
    if (picked.length >= take) break;
    const repeatedPerson = picked.some((item) => item.friend?.user_id === candidate.friend?.user_id);
    if (repeatedPerson && shuffled.length > take) continue;
    picked.push(candidate);
  }
  // Friend diversity can leave the slice short (one person leading several
  // comparisons): top up with whatever is left rather than show fewer lines.
  for (const candidate of shuffled) {
    if (picked.length >= take) break;
    if (!picked.includes(candidate)) picked.push(candidate);
  }

  try {
    if (store) store.setItem(storageKey, JSON.stringify(picked.map((item) => item.id)));
  } catch {
    /* storage blocked: the slice is still random, just not remembered */
  }

  return picked;
}