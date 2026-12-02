// ── Day-split map model ─────────────────────────────────────────────────────
// The pure core of Agente's "Map by day" surface. Everything here is a plain
// function over journey items so the grouping, ordering, colouring and
// optimization rules can be tested without a map, a network call or a record.
//
// One day = one calendar date in the SEGMENT's own timezone (the same day key
// the Journey timeline groups by, via tzDateKey), plus a trailing 'unscheduled'
// group for items with no date at all. A stop is one journey item reduced to
// its primary point: point items (hotel/activity) use `place`; route items
// (flight/car/train/cruise) use their ARRIVAL place, because a day's map is
// about where the group ends up, not the corridor it crossed to get there.

import { tzDateKey } from './formatPlaceTime';
import { haversineKm } from './journeyMap';

export const UNSCHEDULED = 'unscheduled';

// ── One day, one colour ─────────────────────────────────────────────────────
// The curated day palette. A day's colour is used for THREE things and must
// never diverge: its chip in the strip, the polyline of its trajectory, and the
// numbered pin markers of its stops (see DayMapCanvas). It is assigned by day
// INDEX over the date-sorted day list, so it is deterministic across reloads,
// devices and sessions — the same trip always draws the same colours.
//
// Curation rules:
//  · eight well-separated hues, so two ADJACENT days never look alike, and the
//    cycle only repeats after 8 days (never side by side);
//  · every colour is dark enough for white numerals to clear WCAG AA on the
//    pin (contrast with #FFFFFF ≥ 4:1), and saturated enough to stay readable
//    as a 3px line on both the light canvas and the ink navy one;
//  · the first colour is the brand terracotta, so Day 1 always reads as ours.
export const DAY_COLORS = [
  '#D9503F', // 1 terracotta (brand)
  '#2C6E8A', // 2 teal
  '#6E4FA3', // 3 violet
  '#2E8457', // 4 green
  '#A9701A', // 5 ochre
  '#B04A78', // 6 magenta
  '#3A63A8', // 7 royal blue
  '#6B7A2F', // 8 olive
];

// Straight-line distance is not road distance: this factor and the average speed
// turn it into the honest "estimated" figure the stats card shows.
export const ROAD_FACTOR = 1.28;
export const AVG_KMH = 26;

const ROUTE_TYPES = ['flight', 'car', 'train', 'cruise'];

export const dayColorAt = (index) => DAY_COLORS[((index % DAY_COLORS.length) + DAY_COLORS.length) % DAY_COLORS.length];

const isCoord = (p) => !!p && typeof p.lat === 'number' && typeof p.lng === 'number'
  && Number.isFinite(p.lat) && Number.isFinite(p.lng);

// The one point a day's map pins for an item, or null when nothing is resolved.
export function itemPrimaryPoint(item) {
  if (!item) return null;
  const pick = ROUTE_TYPES.includes(item.type)
    ? (isCoord(item.to_place) ? item.to_place : (isCoord(item.from_place) ? item.from_place : null))
    : (isCoord(item.place) ? item.place : null);
  if (!pick) return null;
  return {
    lat: pick.lat,
    lng: pick.lng,
    name: pick.name || pick.city || '',
    city: pick.city || '',
    country: pick.country || '',
  };
}

const timeOf = (item) => (item?.start_datetime ? new Date(item.start_datetime).getTime() : null);
const createdOf = (item) => (item?.created_date ? new Date(item.created_date).getTime() : 0);

// Stop order inside a day: timed stops first in chronological order, then the
// untimed ones in creation order. Ties fall back to the record id so the order
// is fully deterministic (two items saved in the same second never swap places
// between renders or between the map and the list).
export function orderDayItems(items) {
  return [...(items || [])].sort((a, b) => {
    const ta = timeOf(a);
    const tb = timeOf(b);
    if (ta != null && tb != null && ta !== tb) return ta - tb;
    if (ta != null && tb == null) return -1;
    if (ta == null && tb != null) return 1;
    const ca = createdOf(a);
    const cb = createdOf(b);
    if (ca !== cb) return ca - cb;
    return String(a?.id || '').localeCompare(String(b?.id || ''));
  });
}

// Distance + time estimate for an ordered stop list. Only consecutive MAPPED
// pairs count; a stop without coordinates is never silently treated as zero
// distance, it simply breaks the chain (and is reported in `unmapped`).
export function dayTotals(stops) {
  const list = stops || [];
  let km = 0;
  let legs = 0;
  for (let i = 1; i < list.length; i += 1) {
    const d = haversineKm(list[i - 1], list[i]);
    if (d == null) continue;
    km += d * ROAD_FACTOR;
    legs += 1;
  }
  return {
    stops: list.length,
    legs,
    distanceKm: Math.round(km * 10) / 10,
    minutes: Math.round((km / AVG_KMH) * 60),
  };
}

// The route segments of a day: one per consecutive pair of mapped stops, each
// with its own distance/time estimate. This is what the map's polyline is drawn
// from, and what a future per-leg row would read — one shape, one source.
export function daySegments(stops) {
  const list = stops || [];
  const out = [];
  for (let i = 1; i < list.length; i += 1) {
    const km = legKm(list[i - 1], list[i]);
    if (km == null) continue;
    out.push({
      fromId: list[i - 1].id,
      toId: list[i].id,
      distanceKm: Math.round(km * 10) / 10,
      minutes: Math.round((km / AVG_KMH) * 60),
    });
  }
  return out;
}

// The dominant city of a day ("Naples area"), used as the stats card's cluster
// label. Ties resolve to the city of the earliest stop, so the label is stable.
export function dayArea(stops) {
  const counts = new Map();
  (stops || []).forEach((s) => {
    const city = (s.city || '').trim();
    if (!city) return;
    const entry = counts.get(city) || { city, n: 0, first: counts.size };
    entry.n += 1;
    counts.set(city, entry);
  });
  const ranked = [...counts.values()].sort((a, b) => (b.n - a.n) || (a.first - b.first));
  return ranked[0]?.city || '';
}

// One item → one stop. `seq` is the 1-based pin number on the day's map and the
// number on its card, so the two can never disagree.
function toStop(item, seq) {
  const point = itemPrimaryPoint(item);
  return {
    id: item.id,
    itemId: item.id,
    seq,
    lat: point.lat,
    lng: point.lng,
    name: point.name || item.title || '',
    city: point.city || '',
    title: item.title || '',
    type: item.type,
    at: item.start_datetime || null,
    timed: !!item.start_datetime,
  };
}

// Group the trip into days. Returns days in calendar order (undated last), each
// with its own colour, numbered stops, unmapped items and totals.
export function buildDayMaps(items, { tzMap = {} } = {}) {
  const groups = new Map();
  (items || []).forEach((item) => {
    if (!item || item.is_deleted === true) return;
    const key = item.start_datetime ? tzDateKey(item.start_datetime, tzMap[item.id]) : UNSCHEDULED;
    const list = groups.get(key) || [];
    list.push(item);
    groups.set(key, list);
  });

  const keys = [...groups.keys()].sort((a, b) => {
    if (a === b) return 0;
    if (a === UNSCHEDULED) return 1;
    if (b === UNSCHEDULED) return -1;
    return a.localeCompare(b);
  });

  return keys.map((key, index) => {
    const stops = [];
    const unmapped = [];
    const ordered = orderDayItems(groups.get(key));
    ordered.forEach((item) => {
      if (!itemPrimaryPoint(item)) {
        unmapped.push({ id: item.id, title: item.title || '' });
        return;
      }
      stops.push(toStop(item, stops.length + 1));
    });
    return {
      key,
      index,
      color: dayColorAt(index),
      label: key === UNSCHEDULED ? '' : `Day ${index + 1}`,
      stops,
      segments: daySegments(stops),
      unmapped,
      items: ordered,
      totals: dayTotals(stops),
      area: dayArea(stops),
    };
  });
}

// Which day is actually shown. The selection is DERIVED from the day list every
// render: a day handed over by the Journey page (?day=) wins while it still
// exists, and otherwise the first day takes over — so a stale or deleted day
// can never leave the map pointing at nothing. This is the whole Agente ↔
// Journey day-sync contract, kept pure so it can be tested.
export function resolveActiveDayKey(days, selectedKey) {
  const list = days || [];
  return list.some((d) => d.key === selectedKey) ? selectedKey : (list[0]?.key || '');
}

// Renumber a stop list so `seq` always matches its position (used after an
// optimization preview reorders the day).
export function renumber(stops) {
  return (stops || []).map((s, i) => ({ ...s, seq: i + 1 }));
}

// The number a stop shows on the map AND on its journey card: one map from the
// segment id to the stop's position in the day, so the pin and the card can
// never disagree — including when an optimization preview reorders the day.
export function stopNumberMap(stops) {
  const map = new Map();
  (stops || []).forEach((s) => { if (s && s.itemId) map.set(s.itemId, s.seq); });
  return map;
}

export function reorderStops(stops, orderIds) {
  const byId = new Map((stops || []).map((s) => [s.id, s]));
  const ordered = [];
  (orderIds || []).forEach((id) => {
    const s = byId.get(id);
    if (s) { ordered.push(s); byId.delete(id); }
  });
  byId.forEach((s) => ordered.push(s));
  return renumber(ordered);
}

const legKm = (a, b) => {
  const d = haversineKm(a, b);
  return d == null ? null : d * ROAD_FACTOR;
};

// ── Route optimization (preview only) ───────────────────────────────────────
// Two objectives, both greedy and fully deterministic:
//  - 'times'   : the day's FIRST and LAST stops are anchors — a morning pickup
//                and an evening booking cannot move — and only the middle of
//                the day is re-ordered nearest-first. This is the honest
//                version of "respect opening hours": we pin what the itinerary
//                already fixes rather than invent hours we do not have.
//  - 'shortest': only the day's first stop and the user's locked stops stay
//                put; everything else is re-ordered nearest-neighbour, which
//                is what removes backtracking.
// Locked stops always keep their exact position, and nothing here writes to a
// record: the caller shows the result as a preview the user has to accept.
export function optimizeDayStops(stops, { objective = 'shortest', lockedIds = [] } = {}) {
  const list = stops || [];
  const before = dayTotals(list);
  if (list.length < 3) {
    return { stops: list, order: list.map((s) => s.id), before, after: before, savedKm: 0, savedMinutes: 0, changed: false, anchored: list.length };
  }
  const locked = lockedIds instanceof Set ? lockedIds : new Set(lockedIds || []);
  const anchorAt = new Map();
  anchorAt.set(0, list[0]);
  // "Respect times": the day's last stop is a fixed booking too.
  if (objective === 'times') anchorAt.set(list.length - 1, list[list.length - 1]);
  list.forEach((s, i) => {
    if (i > 0 && locked.has(s.id)) anchorAt.set(i, s);
  });

  const movable = list.filter((s, i) => i > 0 && !anchorAt.has(i));
  const result = new Array(list.length).fill(null);
  anchorAt.forEach((s, i) => { result[i] = s; });

  const freeIndices = [];
  for (let i = 0; i < list.length; i += 1) if (!result[i]) freeIndices.push(i);

  let cursor = result[0];
  let remaining = movable;
  freeIndices.forEach((idx) => {
    if (!remaining.length) return;
    let best = 0;
    let bestKm = Infinity;
    remaining.forEach((s, k) => {
      const d = legKm(cursor, s);
      const score = d == null ? Infinity : d;
      if (score < bestKm) { bestKm = score; best = k; }
    });
    const [chosen] = remaining.splice(best, 1);
    result[idx] = chosen;
    cursor = chosen;
  });

  const ordered = renumber(result.filter(Boolean));
  const after = dayTotals(ordered);
  const savedKm = Math.max(0, Math.round((before.distanceKm - after.distanceKm) * 10) / 10);
  const savedMinutes = Math.max(0, before.minutes - after.minutes);
  return {
    stops: ordered,
    order: ordered.map((s) => s.id),
    before,
    after,
    savedKm,
    savedMinutes,
    changed: ordered.some((s, i) => s.id !== list[i]?.id),
    anchored: anchorAt.size,
  };
}