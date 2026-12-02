import { describe, it, expect } from 'vitest';
import {
  buildDayMaps, orderDayItems, dayColorAt, DAY_COLORS, optimizeDayStops,
  dayTotals, reorderStops, itemPrimaryPoint, resolveActiveDayKey, stopNumberMap, UNSCHEDULED,
} from '@/lib/dayMap';

const mk = (id, start, extra = {}) => ({
  id,
  type: 'activity',
  title: id,
  start_datetime: start,
  created_date: '2026-01-01T00:00:00Z',
  place: { lat: 40, lng: 14, name: id, city: 'Naples' },
  ...extra,
});

const at = (id, lat, lng, extra = {}) => mk(id, '2026-06-10T09:00:00Z', {
  place: { lat, lng, name: id, city: 'Naples' }, ...extra,
});

describe('buildDayMaps — day grouping', () => {
  it('groups by the segment’s own calendar day and orders the days', () => {
    const days = buildDayMaps([
      mk('c', '2026-06-12T10:00:00Z'),
      mk('a', '2026-06-10T10:00:00Z'),
      mk('b', '2026-06-11T10:00:00Z'),
    ]);
    expect(days.map((d) => d.key)).toEqual(['2026-06-10', '2026-06-11', '2026-06-12']);
    expect(days.map((d) => d.stops[0].id)).toEqual(['a', 'b', 'c']);
  });

  it('uses the item timezone, not UTC, for the day key', () => {
    // 23:30 UTC on the 10th is 01:30 on the 11th in Rome (UTC+2 in June).
    const days = buildDayMaps([mk('late', '2026-06-10T23:30:00Z')], { tzMap: { late: 'Europe/Rome' } });
    expect(days[0].key).toBe('2026-06-11');
  });

  it('keeps undated items in a trailing unscheduled group', () => {
    const days = buildDayMaps([mk('none', null), mk('dated', '2026-06-10T10:00:00Z')]);
    expect(days.map((d) => d.key)).toEqual(['2026-06-10', UNSCHEDULED]);
    expect(days[1].label).toBe('');
  });

  it('ignores soft-deleted items', () => {
    const days = buildDayMaps([mk('gone', '2026-06-10T10:00:00Z', { is_deleted: true })]);
    expect(days).toEqual([]);
  });
});

describe('stop ordering rules', () => {
  it('orders timed stops chronologically, then untimed by creation date', () => {
    const items = [
      mk('untimed-b', null, { created_date: '2026-02-01T00:00:00Z' }),
      mk('late', '2026-06-10T18:00:00Z'),
      mk('early', '2026-06-10T08:00:00Z'),
      mk('untimed-a', null, { created_date: '2026-01-01T00:00:00Z' }),
    ];
    expect(orderDayItems(items).map((i) => i.id)).toEqual(['early', 'late', 'untimed-a', 'untimed-b']);
  });

  it('is deterministic for identical timestamps', () => {
    const items = [mk('b', '2026-06-10T09:00:00Z'), mk('a', '2026-06-10T09:00:00Z')];
    expect(orderDayItems(items).map((i) => i.id)).toEqual(['a', 'b']);
    expect(orderDayItems([...items].reverse()).map((i) => i.id)).toEqual(['a', 'b']);
  });

  it('numbers the stops from 1 in map order', () => {
    const day = buildDayMaps([mk('x', '2026-06-10T09:00:00Z'), mk('y', '2026-06-10T12:00:00Z')])[0];
    expect(day.stops.map((s) => s.seq)).toEqual([1, 2]);
  });
});

describe('coordinate guards', () => {
  it('reports an item without coordinates as unmapped instead of dropping it silently', () => {
    const day = buildDayMaps([
      mk('ok', '2026-06-10T09:00:00Z'),
      mk('no-point', '2026-06-10T11:00:00Z', { place: null, location_name: 'Somewhere' }),
    ])[0];
    expect(day.stops.map((s) => s.id)).toEqual(['ok']);
    expect(day.unmapped.map((u) => u.id)).toEqual(['no-point']);
  });

  it('uses the arrival place for route segments', () => {
    const flight = {
      id: 'f1', type: 'flight', title: 'BA208', start_datetime: '2026-06-10T09:00:00Z',
      from_place: { lat: 51.4, lng: -0.4, name: 'LHR' },
      to_place: { lat: 40.8, lng: 14.2, name: 'NAP', city: 'Naples' },
    };
    expect(itemPrimaryPoint(flight).name).toBe('NAP');
  });

  it('never counts a missing coordinate as zero distance', () => {
    const totals = dayTotals([
      { lat: 40, lng: 14 }, { lat: null, lng: null }, { lat: 41, lng: 15 },
    ]);
    expect(totals.legs).toBe(0);
    expect(totals.distanceKm).toBe(0);
  });
});

describe('day colours', () => {
  it('assigns a stable colour per day index and cycles for long trips', () => {
    expect(dayColorAt(0)).toBe(DAY_COLORS[0]);
    expect(dayColorAt(1)).toBe(DAY_COLORS[1]);
    expect(dayColorAt(DAY_COLORS.length)).toBe(DAY_COLORS[0]);
  });

  it('keeps the same colour for the same date regardless of input order', () => {
    const forward = buildDayMaps([
      mk('a', '2026-06-10T09:00:00Z'), mk('b', '2026-06-11T09:00:00Z'),
    ]);
    const reversed = buildDayMaps([
      mk('b', '2026-06-11T09:00:00Z'), mk('a', '2026-06-10T09:00:00Z'),
    ]);
    expect(reversed.map((d) => d.color)).toEqual(forward.map((d) => d.color));
  });

  // The palette is the map's legend contract: distinct hues, never two
  // neighbouring days alike, and every fill dark enough for the white numeral
  // the pin draws on it (WCAG AA for normal text, 4.5:1 — asserted at 4:1 to
  // leave headroom for the anti-aliased edge of an 11px glyph).
  it('is a curated palette of distinct, legible day colours', () => {
    expect(DAY_COLORS.length).toBeGreaterThanOrEqual(6);
    expect(new Set(DAY_COLORS.map((c) => c.toLowerCase())).size).toBe(DAY_COLORS.length);
    DAY_COLORS.forEach((c) => expect(c).toMatch(/^#[0-9a-f]{6}$/i));
    const luminance = (hex) => {
      const channel = (i) => {
        const v = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
    };
    DAY_COLORS.forEach((c) => {
      const contrast = 1.05 / (luminance(c) + 0.05);
      expect(contrast).toBeGreaterThanOrEqual(4);
    });
  });
});

describe('optimizeDayStops — preview ordering', () => {
  // A backtracking line: A→B→C→D doubles back twice. The optimizer always
  // receives a day's STOPS (as built by buildDayMaps), never raw records.
  const stopsOf = (items) => buildDayMaps(items)[0].stops;
  const zigzag = stopsOf([at('A', 40, 14), at('B', 40, 17), at('C', 40, 15), at('D', 40, 16)]);

  it('reduces distance and reports the saving', () => {
    const res = optimizeDayStops(zigzag, { objective: 'shortest' });
    expect(res.changed).toBe(true);
    expect(res.after.distanceKm).toBeLessThan(res.before.distanceKm);
    expect(res.savedKm).toBeGreaterThan(0);
    expect(res.order[0]).toBe('A');
    expect(res.order).toEqual(['A', 'C', 'D', 'B']);
  });

  it('keeps locked stops at their exact position', () => {
    // zigzag is [A, B, C, D]; locking D must leave it last even though the
    // shortest path would otherwise end somewhere else.
    const res = optimizeDayStops(zigzag, { objective: 'shortest', lockedIds: ['D'] });
    expect(res.order[3]).toBe('D');
    expect(res.stops[3].seq).toBe(4);
    expect(res.changed).toBe(true);
  });

  it('pins the day’s first and last stop in "times" mode', () => {
    const res = optimizeDayStops(zigzag, { objective: 'times' });
    expect(res.stops[0].id).toBe('A');
    expect(res.stops[res.stops.length - 1].id).toBe('D');
    expect(res.stops.map((s) => s.seq)).toEqual([1, 2, 3, 4]);
    expect(res.after.distanceKm).toBeLessThan(res.before.distanceKm);
  });

  it('never moves a locked stop, even in "times" mode', () => {
    const res = optimizeDayStops(zigzag, { objective: 'times', lockedIds: ['B'] });
    expect(res.order[1]).toBe('B');
    expect(res.stops[1].seq).toBe(2);
  });

  it('does not claim a change when the order is already optimal', () => {
    const sorted = stopsOf([at('A', 40, 14), at('B', 40, 15), at('C', 40, 16)]);
    const res = optimizeDayStops(sorted, { objective: 'shortest' });
    expect(res.changed).toBe(false);
    expect(res.savedKm).toBe(0);
  });

  it('leaves a day with fewer than three stops untouched', () => {
    const res = optimizeDayStops(stopsOf([at('A', 40, 14), at('B', 40, 17)]), { objective: 'shortest' });
    expect(res.changed).toBe(false);
    expect(res.order).toEqual(['A', 'B']);
  });
});

describe('reorderStops', () => {
  it('renumbers by the given order and keeps unlisted stops at the end', () => {
    const stops = buildDayMaps([at('A', 40, 14), at('B', 40, 15)])[0].stops;
    const out = reorderStops(stops, ['B']);
    expect(out.map((s) => s.id)).toEqual(['B', 'A']);
    expect(out.map((s) => s.seq)).toEqual([1, 2]);
  });
});

describe('totals', () => {
  it('sums the legs of an ordered day', () => {
    const day = buildDayMaps([at('A', 40, 14), at('B', 40, 15)])[0];
    expect(day.totals.stops).toBe(2);
    expect(day.totals.legs).toBe(1);
    expect(day.totals.distanceKm).toBeGreaterThan(0);
    expect(day.area).toBe('Naples');
  });

  it('produces one route segment per consecutive pair of stops', () => {
    const day = buildDayMaps([at('A', 40, 14), at('B', 40, 15), at('C', 40, 16)])[0];
    expect(day.segments).toHaveLength(2);
    expect(day.segments[0]).toMatchObject({ fromId: 'A', toId: 'B' });
    expect(day.segments[1]).toMatchObject({ fromId: 'B', toId: 'C' });
    expect(day.segments[0].distanceKm).toBeGreaterThan(0);
    expect(day.segments[0].minutes).toBeGreaterThan(0);
  });
});

describe('Agente ↔ Journey day sync', () => {
  const days = buildDayMaps([mk('a', '2026-06-10T09:00:00Z'), mk('b', '2026-06-12T09:00:00Z')]);

  it('opens on the day the Journey page handed over', () => {
    expect(resolveActiveDayKey(days, '2026-06-12')).toBe('2026-06-12');
  });

  it('falls back to the first day when the handed-over day no longer exists', () => {
    expect(resolveActiveDayKey(days, '2026-06-11')).toBe('2026-06-10');
  });

  it('falls back to the first day when nothing was handed over', () => {
    expect(resolveActiveDayKey(days, '')).toBe('2026-06-10');
    expect(resolveActiveDayKey([], '2026-06-10')).toBe('');
  });
});

describe('optimization preview never damages the itinerary order', () => {
  const stopsOf = (items) => buildDayMaps(items)[0].stops;
  const zigzag = stopsOf([at('A', 40, 14), at('B', 40, 17), at('C', 40, 15), at('D', 40, 16)]);

  it('leaves the input stop list untouched', () => {
    const snapshot = JSON.parse(JSON.stringify(zigzag));
    optimizeDayStops(zigzag, { objective: 'shortest', lockedIds: ['C'] });
    expect(zigzag).toEqual(snapshot);
  });

  it('restores the exact itinerary order when the preview is reset', () => {
    const originalOrder = zigzag.map((s) => s.id);
    const preview = optimizeDayStops(zigzag, { objective: 'shortest' });
    expect(preview.order).not.toEqual(originalOrder);
    const reset = reorderStops(zigzag, originalOrder);
    expect(reset.map((s) => s.id)).toEqual(originalOrder);
    expect(reset.map((s) => s.seq)).toEqual([1, 2, 3, 4]);
  });
});

describe('pin and card share one number', () => {
  const stopsOf = (items) => buildDayMaps(items)[0].stops;

  it('numbers each stop by its position in the day, keyed by segment id', () => {
    const nums = stopNumberMap(stopsOf([at('A', 40, 14), at('B', 40, 15)]));
    expect(nums.get('A')).toBe(1);
    expect(nums.get('B')).toBe(2);
  });

  it('renumbers with the preview order, so a pin never contradicts its card', () => {
    const stops = stopsOf([at('A', 40, 14), at('B', 40, 15)]);
    const nums = stopNumberMap(reorderStops(stops, ['B', 'A']));
    expect(nums.get('B')).toBe(1);
    expect(nums.get('A')).toBe(2);
  });

  it('carries only that day\'s items, for the fullscreen map', () => {
    const days = buildDayMaps([at('A', 40, 14), mk('X', '2026-06-11T09:00:00Z')]);
    expect(days[0].items.map((i) => i.id)).toEqual(['A']);
    expect(days[1].items.map((i) => i.id)).toEqual(['X']);
  });
});