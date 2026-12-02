import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Mobile guard for the attachment chip: it must be a real button that opens the
// in-app viewer, and it must never carry an href to a private file (an <a> to an
// unsigned private path is exactly what made attachments look broken).
vi.mock('@/lib/i18n', () => ({
  useI18n: () => ({ t: (key) => key, fmt: {} }),
}));
vi.mock('@/components/ui/image', () => ({
  Image: ({ src, alt }) => React.createElement('img', { src, alt }),
}));
// The sheet only exists once it is opened; the chip's own markup is the target.
vi.mock('@/components/tt/FormSheet', () => ({
  default: () => null,
}));
// The real Button pulls in @/lib/utils, which reads `window` at module scope.
vi.mock('@/components/ui/button', () => ({
  Button: ({ children, className, ...props }) => React.createElement('button', { className, ...props }, children),
}));
vi.mock('@/api/base44Client', () => ({
  base44: { integrations: { Core: { CreateFileSignedUrl: () => Promise.resolve({ signed_url: 'x' }) } } },
}));

import AttachmentChip from '@/components/tt/AttachmentChip';

const PRIVATE_REF = 'mp/private/app/abc_reservation-2026-11-21.eml';
const PUBLIC_URL = 'https://base44.app/api/apps/app/files/mp/public/app/ticket.pdf';

describe('AttachmentChip', () => {
  it('shows the file name and a tap target for a private attachment', () => {
    const html = renderToStaticMarkup(<AttachmentChip url={PRIVATE_REF} />);
    expect(html).toContain('abc_reservation-2026');
    expect(html).toContain('<button');
    // No link to the raw private path, and no popup target anywhere.
    expect(html).not.toContain('href="mp/private');
    expect(html).not.toContain('target="_blank"');
  });

  it('renders a public attachment with its own name', () => {
    const html = renderToStaticMarkup(<AttachmentChip url={PUBLIC_URL} />);
    expect(html).toContain('ticket.pdf');
    expect(html).not.toContain('target="_blank"');
  });

  it('offers a remove control only when the chip is editable', () => {
    const editable = renderToStaticMarkup(<AttachmentChip url={PRIVATE_REF} onRemove={() => {}} />);
    const readOnly = renderToStaticMarkup(<AttachmentChip url={PRIVATE_REF} />);
    expect(editable).toContain('Remove attachment');
    expect(readOnly).not.toContain('Remove attachment');
  });
});