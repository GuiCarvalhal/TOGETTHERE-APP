import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// The planning strip is a shortcut into the itinerary, so each day row must be
// a real button with an accessible name, and the panel must disappear when
// there is nothing to say.
vi.mock('@/lib/i18n', () => ({
  useI18n: () => ({
    t: (key, vars) => (vars ? `${key}|${JSON.stringify(vars)}` : key),
    fmt: { formatDate: (d) => String(d) },
  }),
}));

import PlanningSummary from '@/components/inspiration/PlanningSummary';

const iso = (day, hour) => new Date(2026, 4, day, hour, 0).toISOString();

describe('PlanningSummary', () => {
  it('renders one tappable row per planned day with its real count', () => {
    const html = renderToStaticMarkup(React.createElement(PlanningSummary, {
      days: ['2026-05-03', '2026-05-04'],
      journeyItems: [
        { id: 'a', title: 'Flight', start_datetime: iso(3, 9) },
        { id: 'b', title: 'Dinner', start_datetime: iso(3, 20) },
      ],
      readyCount: 1,
      onOpenDay: () => {},
    }));
    expect(html).toContain('2026-05-03');
    expect(html).toContain('inspiration.plannedCount|{&quot;count&quot;:2}');
    expect(html).toContain('aria-label="inspiration.openDay|{&quot;day&quot;:&quot;2026-05-03&quot;}"');
    expect(html).toContain('inspiration.readyCount|{&quot;count&quot;:1}');
    expect(html).toContain('inspiration.planningHint');
    // only the day that actually has segments gets a row
    expect(html).not.toContain('2026-05-04');
  });

  it('renders nothing when there is no plan and nothing ready', () => {
    const html = renderToStaticMarkup(React.createElement(PlanningSummary, {
      days: ['2026-05-03'],
      journeyItems: [],
      readyCount: 0,
    }));
    expect(html).toBe('');
  });

  it('keeps the panel visible with ready ideas even on an empty plan', () => {
    const html = renderToStaticMarkup(React.createElement(PlanningSummary, {
      days: ['2026-05-03'],
      journeyItems: [],
      readyCount: 3,
    }));
    expect(html).toContain('inspiration.planningEmpty');
    expect(html).toContain('inspiration.readyCount|{&quot;count&quot;:3}');
  });
});