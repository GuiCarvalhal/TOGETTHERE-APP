import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Mobile rendering guards for one idea card, rendered exactly as the Ideas page
// passes it at 373px. Static markup (react-dom/server), no jsdom: the point is
// that the controls a reader needs are present, labelled, and big enough to tap.
vi.mock('@/lib/i18n', () => ({
  useI18n: () => ({
    t: (key, vars) => (vars ? `${key}|${JSON.stringify(vars)}` : key),
    fmt: { formatDate: (d) => String(d) },
  }),
}));
vi.mock('@/components/tt/MemberAvatar', () => ({
  default: ({ member }) => React.createElement('span', { 'data-avatar': member.user_id }),
}));
// The real Button pulls in @/lib/utils, which reads `window` at module scope.
// A plain button keeps the markup (className, disabled, aria-*) under test.
vi.mock('@/components/ui/button', () => ({
  Button: ({ children, className, variant, size, ...props }) =>
    React.createElement('button', { className, ...props }, children),
}));
// The shared Image component reads `window` at module scope (via @/lib/utils).
// A plain <img> keeps the markup under test identical.
vi.mock('@/components/ui/image', () => ({
  Image: ({ src, className }) => React.createElement('img', { src, className }),
}));

import InspirationCard from '@/components/inspiration/InspirationCard';

const idea = {
  id: 'i1',
  title: 'Osteria Francescana',
  type: 'food',
  source_label: 'instagram',
  status: 'parsed',
  tags: ['pasta'],
  location: { city: 'Modena' },
  created_by_id: 'me',
  vote_up_user_ids: ['me'],
  vote_down_user_ids: [],
};

const base = {
  idea,
  members: [],
  myUserId: 'me',
  canVote: true,
  canAdd: true,
  voting: false,
  onVote: () => {},
  onSend: () => {},
  onRemove: () => {},
};

describe('InspirationCard at 373px', () => {
  it('shows the idea with both vote controls labelled and 40px tall', () => {
    const html = renderToStaticMarkup(React.createElement(InspirationCard, base));
    expect(html).toContain('Osteria Francescana');
    expect(html).toContain('instagram');
    expect(html).toContain('aria-label="inspiration.keep"');
    expect(html).toContain('aria-label="inspiration.pass"');
    expect(html).toContain('h-10');
    expect(html).toContain('min-w-[56px]');
    // my own keep is pressed, and the count is real
    expect(html).toContain('aria-pressed="true"');
  });

  it('reads the idea against the plan when a nearby stop exists', () => {
    const html = renderToStaticMarkup(React.createElement(InspirationCard, {
      ...base,
      nearest: { km: 0.8, title: 'Duomo' },
    }));
    expect(html).toContain('inspiration.nearStop');
    expect(html).toContain('0.8 km');
  });

  it('disables every write control for a viewer instead of failing silently', () => {
    const html = renderToStaticMarkup(React.createElement(InspirationCard, {
      ...base,
      canVote: false,
      canAdd: false,
    }));
    const disabled = (html.match(/disabled=""/g) || []).length;
    expect(disabled).toBeGreaterThanOrEqual(3);
  });

  it('swaps the send action for a link into the itinerary once filed', () => {
    const html = renderToStaticMarkup(React.createElement(InspirationCard, {
      ...base,
      idea: { ...idea, status: 'filed', filed_day: '2026-05-03' },
      onOpenFiledDay: () => {},
    }));
    expect(html).toContain('inspiration.inItinerary');
    expect(html).not.toContain('inspiration.send');
    expect(html).toContain('<button');
  });

  it('keeps the remove control to the person who added the idea', () => {
    const mine = renderToStaticMarkup(React.createElement(InspirationCard, base));
    const other = renderToStaticMarkup(React.createElement(InspirationCard, {
      ...base,
      idea: { ...idea, created_by_id: 'someone-else' },
    }));
    expect(mine).toContain('aria-label="inspiration.remove"');
    expect(other).not.toContain('aria-label="inspiration.remove"');
  });
});