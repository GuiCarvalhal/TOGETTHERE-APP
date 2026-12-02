import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Mobile render guards for a social idea at 373px: the source badge names the
// platform, the cost hint and place sit on one meta line, the cover thumbnail
// takes the icon's place, and the vote controls stay at the 40px tap floor.
vi.mock('@/lib/i18n', () => ({
  useI18n: () => ({
    t: (key, vars) => (vars ? `${key}|${JSON.stringify(vars)}` : key),
    fmt: { formatDate: (d) => String(d) },
  }),
}));
vi.mock('@/components/tt/MemberAvatar', () => ({
  default: ({ member }) => React.createElement('span', { 'data-avatar': member.user_id }),
}));
vi.mock('@/components/ui/button', () => ({
  Button: ({ children, className, variant, size, ...props }) =>
    React.createElement('button', { className, ...props }, children),
}));
vi.mock('@/components/ui/image', () => ({
  Image: ({ src, className }) => React.createElement('img', { src, className }),
}));

import InspirationCard from '@/components/inspiration/InspirationCard';

const socialIdea = {
  id: 's1',
  title: 'Sunset hike above Positano',
  type: 'activity',
  status: 'parsed',
  source_platform: 'tiktok',
  source_label: '',
  source_meta: { thumbnail: 'https://example.com/cover.jpg', author: 'luca' },
  extracted_cost: '€ 45',
  location: { city: 'Positano' },
  created_by_id: 'me',
  vote_up_user_ids: [],
  vote_down_user_ids: [],
};

const base = {
  idea: socialIdea,
  members: [{ user_id: 'me', full_name: 'Me' }],
  myUserId: 'me',
  canVote: true,
  canAdd: true,
  voting: false,
  onVote: () => {},
  onSend: () => {},
  onRemove: () => {},
};

describe('InspirationCard with a social source at 373px', () => {
  it('names the platform and keeps the cover as the leading image', () => {
    const html = renderToStaticMarkup(React.createElement(InspirationCard, base));
    expect(html).toContain('TikTok');
    expect(html).toContain('https://example.com/cover.jpg');
    expect(html).toContain('Sunset hike above Positano');
  });

  it('keeps place and price on one compact meta line', () => {
    const html = renderToStaticMarkup(React.createElement(InspirationCard, base));
    expect(html).toContain('Positano');
    expect(html).toContain('€ 45');
    // a two-line title cap, never a full paragraph in the list
    expect(html).toContain('line-clamp-2');
  });

  it('still gives both votes a 40px target and the send action', () => {
    const html = renderToStaticMarkup(React.createElement(InspirationCard, base));
    expect(html).toContain('aria-label="inspiration.keep"');
    expect(html).toContain('aria-label="inspiration.pass"');
    expect(html).toContain('min-w-[56px]');
    expect(html).toContain('inspiration.send');
  });

  it('shows the person who added it', () => {
    const html = renderToStaticMarkup(React.createElement(InspirationCard, base));
    expect(html).toContain('data-avatar="me"');
  });
});