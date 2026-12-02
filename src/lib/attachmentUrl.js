import { base44 } from '@/api/base44Client';

// Every attachment in the app is stored as one of two things:
//   • a PUBLIC url   (form uploads: https://…/files/mp/public/…)
//   • a PRIVATE file reference (an imported email: mp/private/<app>/<file>)
// A signed URL must never be stored — it expires in minutes — but older rows may
// still hold one, so a stored signed URL is recognised and re-signed from its
// path instead of being opened as-is. That is what used to make an old
// attachment look broken.

const HTTP_URL = /^https?:\/\//i;
const PRIVATE_MEDIA_URL = /media\.base44\.com\/files\/private\/(.+)$/i;
const PRIVATE_REF = /^mp\/private\//i;

export class AttachmentError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

function clean(value) {
  return String(value ?? '').trim();
}

// The private file reference behind any stored value, or '' when the value is a
// real public URL that needs no signing.
export function toFileUri(ref) {
  const value = clean(ref);
  if (!value) return '';
  const signed = value.match(PRIVATE_MEDIA_URL);
  if (signed) return `mp/private/${signed[1].split('?')[0].split('#')[0]}`;
  if (HTTP_URL.test(value)) return '';
  if (PRIVATE_REF.test(value)) return value.split('?')[0].split('#')[0];
  // A bare relative path (legacy) is treated as a private reference.
  return value.split('?')[0].split('#')[0];
}

export function isPrivate(ref) {
  return !!toFileUri(ref);
}

export function isPublicUrl(ref) {
  const value = clean(ref);
  return HTTP_URL.test(value) && !PRIVATE_MEDIA_URL.test(value);
}

export function fileNameOf(ref) {
  const value = clean(ref);
  if (!value) return '';
  const tail = value.split('?')[0].split('/').pop() || value;
  try {
    return decodeURIComponent(tail);
  } catch {
    return tail;
  }
}

export function attachmentKind(ref) {
  const name = fileNameOf(ref).toLowerCase();
  if (/\.(png|jpe?g|webp|gif|avif|heic)$/.test(name)) return 'image';
  if (/\.pdf$/.test(name)) return 'pdf';
  if (/\.(eml|msg|txt|ics)$/.test(name)) return 'other';
  return 'other';
}

// Why a file could not be opened, as a stable code the UI translates:
// missing (removed/expired), denied (no access) or failed (anything else).
export function attachmentErrorCode(error) {
  const status = error?.response?.status || error?.status;
  if (status === 401 || status === 403) return 'denied';
  if (status === 404) return 'missing';
  const message = String(error?.message || '').toLowerCase();
  if (message.includes('not found') || message.includes('no such file')) return 'missing';
  if (message.includes('denied') || message.includes('forbidden')) return 'denied';
  return 'failed';
}

// A URL that can actually be opened right now: public files pass through, private
// files get a fresh short-lived signed URL. Throws AttachmentError('missing' |
// 'denied' | 'failed') so the caller can say exactly what went wrong.
export async function resolveAttachmentUrl(ref) {
  if (!clean(ref)) throw new AttachmentError('missing');
  const fileUri = toFileUri(ref);
  if (!fileUri) return clean(ref);
  try {
    const res = await base44.integrations.Core.CreateFileSignedUrl({ file_uri: fileUri });
    const signed = (res?.data || res)?.signed_url;
    if (!signed) throw new AttachmentError('failed');
    return signed;
  } catch (error) {
    throw new AttachmentError(error?.code || attachmentErrorCode(error));
  }
}