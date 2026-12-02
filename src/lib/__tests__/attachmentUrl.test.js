import { describe, it, expect, vi, beforeEach } from 'vitest';

const signed = vi.fn();
vi.mock('@/api/base44Client', () => ({
  base44: { integrations: { Core: { CreateFileSignedUrl: (...args) => signed(...args) } } },
}));

import {
  AttachmentError,
  attachmentErrorCode,
  attachmentKind,
  fileNameOf,
  isPrivate,
  isPublicUrl,
  resolveAttachmentUrl,
  toFileUri,
} from '@/lib/attachmentUrl';

const PRIVATE_REF = 'mp/private/app123/abc_reservation-2026-11-21.eml';
const PUBLIC_URL = 'https://base44.app/api/apps/app123/files/mp/public/app123/foto.png';
// A signed URL must never be stored, but legacy rows may hold one.
const STALE_SIGNED = 'https://media.base44.com/files/private/app123/abc_reservation-2026-11-21.eml?token=expired&x=1';

describe('attachment references', () => {
  it('keeps a public upload as a URL and never signs it', () => {
    expect(isPublicUrl(PUBLIC_URL)).toBe(true);
    expect(isPrivate(PUBLIC_URL)).toBe(false);
    expect(toFileUri(PUBLIC_URL)).toBe('');
  });

  it('recognises a private file reference', () => {
    expect(isPrivate(PRIVATE_REF)).toBe(true);
    expect(isPublicUrl(PRIVATE_REF)).toBe(false);
    expect(toFileUri(PRIVATE_REF)).toBe(PRIVATE_REF);
  });

  it('recovers the file reference behind a stale signed URL', () => {
    expect(isPublicUrl(STALE_SIGNED)).toBe(false);
    expect(toFileUri(STALE_SIGNED)).toBe('mp/private/app123/abc_reservation-2026-11-21.eml');
  });

  it('reads a file name out of either shape', () => {
    expect(fileNameOf(PUBLIC_URL)).toBe('foto.png');
    expect(fileNameOf(PRIVATE_REF)).toBe('abc_reservation-2026-11-21.eml');
    expect(fileNameOf(`${PUBLIC_URL}?v=2`)).toBe('foto.png');
  });

  it('classifies the preview kind from the name', () => {
    expect(attachmentKind('a/photo.JPG')).toBe('image');
    expect(attachmentKind('a/ticket.pdf')).toBe('pdf');
    expect(attachmentKind('a/reservation.eml')).toBe('other');
  });
});

describe('resolveAttachmentUrl', () => {
  beforeEach(() => signed.mockReset());

  it('signs a private reference, including a stale signed URL', async () => {
    signed.mockResolvedValue({ data: { signed_url: 'https://media.base44.com/files/private/fresh' } });
    await expect(resolveAttachmentUrl(PRIVATE_REF)).resolves.toBe('https://media.base44.com/files/private/fresh');
    expect(signed).toHaveBeenCalledWith({ file_uri: PRIVATE_REF });
  });

  it('returns a public URL untouched', async () => {
    await expect(resolveAttachmentUrl(PUBLIC_URL)).resolves.toBe(PUBLIC_URL);
    expect(signed).not.toHaveBeenCalled();
  });

  it('reports a removed file instead of opening nothing', async () => {
    const error = await resolveAttachmentUrl(PRIVATE_REF).catch((e) => e);
    expect(error).toBeInstanceOf(AttachmentError);
    expect(error.code).toBe('failed');
  });

  it('names why a file cannot be opened, so the reader is told', () => {
    expect(attachmentErrorCode({ response: { status: 404 } })).toBe('missing');
    expect(attachmentErrorCode({ response: { status: 403 } })).toBe('denied');
    expect(attachmentErrorCode({ status: 401 })).toBe('denied');
    expect(attachmentErrorCode({ message: 'File not found' })).toBe('missing');
    expect(attachmentErrorCode(new Error('boom'))).toBe('failed');
  });

  it('treats an empty reference as a missing file', async () => {
    await expect(resolveAttachmentUrl('')).rejects.toMatchObject({ code: 'missing' });
  });
});