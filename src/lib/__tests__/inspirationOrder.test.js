import { describe, it, expect } from 'vitest';
import { dayKey, haversineKm, itemsOnDay, suggestSlot } from '../inspirationOrder';

const local = (d, h, m = 0) => new Date(2026, 4, d, h, m).toISOString();

describe('inspiration day ordering', () => {
  it('keys a day by the local calendar date', () => {
    expect(dayKey(new Date(2026, 4, 3, 23, 30))).toBe('2026-05-03');
    expect(dayKey('')).toBe('');
    expect(dayKey('not-a-date')).toBe('');
  });

  it('measures distance in kilometres', () => {
    const rome = { lat: 41.9028, lng: 12.4964 };
    const florence = { lat: 43.7696, lng: 11.2558 };
    expect(haversineKm(rome, florence)).toBeGreaterThan(225);
    expect(haversineKm(rome, florence)).toBeLessThan(240);
    expect(haversineKm(rome, null)).toBe(null);
    expect(haversineKm({ lat: 'x' }, rome)).toBe(null);
  });

  it('filters one local day in time order', () => {
    const items = [
      { id: 'b', start_datetime: local(3, 15) },
      { id: 'a', start_datetime: local(3, 9) },
      { id: 'c', start_datetime: local(4, 9) },
      { id: 'd' },
    ];
    expect(itemsOnDay(items, '2026-05-03').map((i) => i.id)).toEqual(['a', 'b']);
    expect(itemsOnDay(items, '2026-05-04').map((i) => i.id)).toEqual(['c']);
    expect(itemsOnDay(items, '2026-05-05')).toEqual([]);
  });

  it('suggests the closest stop and a time right after it', () => {
    const dayItems = [
      { id: 'near', title: 'Near', start_datetime: local(3, 10), end_datetime: local(3, 11), place: { lat: 41.9, lng: 12.5 } },
      { id: 'far', title: 'Far', start_datetime: local(3, 16), end_datetime: local(3, 17), place: { lat: 43.77, lng: 11.25 } },
    ];
    const result = suggestSlot(dayItems, { lat: 41.905, lng: 12.5 });
    expect(result.nearest.id).toBe('near');
    expect(result.nearest.km).toBeLessThan(1);
    expect(result.suggestedTime).toBe('12:00');
  });

  it('anchors the last stop when the idea has no coordinates', () => {
    const dayItems = [
      { id: 'a', start_datetime: local(3, 10), end_datetime: local(3, 11) },
      { id: 'b', start_datetime: local(3, 18), end_datetime: local(3, 19) },
    ];
    const result = suggestSlot(dayItems, null);
    expect(result.nearest).toBe(null);
    expect(result.suggestedTime).toBe('20:00');
  });

  it('has nothing to suggest on an empty day', () => {
    expect(suggestSlot([], { lat: 1, lng: 1 })).toEqual({ nearest: null, suggestedTime: '' });
  });
});