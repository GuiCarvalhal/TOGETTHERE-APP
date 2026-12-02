// Inspiration Inbox — the pure core of the import pipeline.
//
// Everything here is deterministic and side-effect free so it can be unit
// tested and reused by every entry point (paste a link, paste text, pick a
// place, vote, send to itinerary):
//   - URL canonicalization + title/source derivation
//   - type + tag inference
//   - duplicate detection (canonical URL, place identity, fuzzy title)
//   - vote state (a user is in at most one of the two arrays, toggle-safe)
//   - mapping an idea onto the standard journey-item payload
//
// The backend functions only do I/O; the decisions live here.

import { normalizeItemType, sanitizePlace, buildStandardItemPayload } from './journeyItemContract.ts';

export type InspirationType = 'place' | 'food' | 'stay' | 'activity' | 'other';
export type VoteValue = 'up' | 'down' | 'none';

const TRACKING_KEYS = new Set([
  'fbclid', 'gclid', 'dclid', 'msclkid', 'yclid', 'igshid', 'mc_cid', 'mc_eid',
  'si', 's', 'ref', 'ref_', 'ref_src', 'ref_url', 'feature', 'share', 'share_id',
  'source', 'campaign', 'trk', 'trkinfo', 'spm', '_ga', 'gclsrc', 'gbraid', 'wbraid',
]);

function isTrackingKey(key: string): boolean {
  const k = (key || '').toLowerCase();
  return k.startsWith('utm_') || TRACKING_KEYS.has(k);
}

function parseHttpUrl(raw: unknown): URL | null {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return null;
  try {
    const u = new URL(text);
    return /^https?:$/.test(u.protocol) ? u : null;
  } catch {
    return null;
  }
}

// The first http(s) URL inside a pasted blob, or ''.
export function extractFirstUrl(text: unknown): string {
  const s = typeof text === 'string' ? text : '';
  const match = s.match(/https?:\/\/[^\s<>"']+/i);
  return match ? match[0].replace(/[).,;!]+$/, '') : '';
}

// Normalized URL used ONLY for duplicate detection. The raw URL is what the
// user opens, so aggressive cleanup here can never break a link.
export function canonicalizeUrl(raw: unknown): string {
  const u = parseHttpUrl(raw);
  if (!u) return '';
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const params = [...u.searchParams.entries()]
    .filter(([k]) => !isTrackingKey(k))
    .sort((a, b) => a[0].localeCompare(b[0]));
  const search = params.length ? '?' + params.map(([k, v]) => `${k}=${v}`).join('&') : '';
  let path = u.pathname.replace(/\/+$/, '');
  if (!path) path = '/';
  return `${host}${path}${search}`;
}

const SOURCE_HOSTS: Array<[RegExp, string]> = [
  [/^(maps\.)?(google\.[a-z.]+|goo\.gl)$/, 'google maps'],
  [/instagram\.com$/, 'instagram'],
  [/tiktok\.com$/, 'tiktok'],
  [/youtube\.com$|youtu\.be$/, 'youtube'],
  [/airbnb\.[a-z.]+$/, 'airbnb'],
  [/booking\.com$/, 'booking'],
  [/tripadvisor\.[a-z.]+$/, 'tripadvisor'],
  [/reddit\.com$/, 'reddit'],
  [/pinterest\.[a-z.]+$/, 'pinterest'],
  [/expedia\.[a-z.]+$/, 'expedia'],
  [/hotels\.com$/, 'hotels'],
];

export function sourceLabelForUrl(raw: unknown): string {
  const u = parseHttpUrl(raw);
  if (!u) return '';
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  for (const [re, label] of SOURCE_HOSTS) if (re.test(host)) return label;
  return host;
}

const JUNK_SEGMENT = /^(p|place|maps|map|watch|reel|reels|shorts|video|pin|explore|locations?|hotels?|rooms?|listing|property|index|home|share|it|en|pt|br|us|uk|es|fr|de)$/i;
const ID_LIKE = /^[0-9a-f-]{8,}$/i;
// Share shortcodes (instagram CxYz123, tiktok 7234..., youtu.be ab12Cd) are
// identifiers, not titles. A segment with digits and no separators reads as a
// code, so it is never used as the idea's name.
const CODE_LIKE = /^[a-z0-9]{5,}$/i;

function humanizeSegment(segment: string): string {
  const beforeComma = segment.split(',')[0];
  const words = decodeURIComponent(beforeComma)
    .replace(/\.(html?|php|aspx?)$/i, '')
    .replace(/[-_+]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!words) return '';
  return words.charAt(0).toUpperCase() + words.slice(1);
}

// Best human title inside a URL. Google Maps puts the place after /place/,
// booking puts it in the last path segment, blogs in the slug — the longest
// readable segment wins, which covers all three.
export function deriveTitleFromUrl(raw: unknown): string {
  const u = parseHttpUrl(raw);
  if (!u) return '';
  const parts = u.pathname.split('/').filter(Boolean);
  const placeIdx = parts.findIndex((p) => /^place$/i.test(p));
  if (placeIdx >= 0 && parts[placeIdx + 1]) {
    const t = humanizeSegment(parts[placeIdx + 1]);
    if (t) return t;
  }
  let best = '';
  for (const p of parts) {
    if (JUNK_SEGMENT.test(p) || ID_LIKE.test(p) || /^\d+$/.test(p)) continue;
    if (CODE_LIKE.test(p) && /\d/.test(p) && !/[-_]/.test(p)) continue;
    const candidate = humanizeSegment(p);
    if (candidate.length > best.length && /[a-z]/i.test(candidate)) best = candidate;
  }
  if (best) return best.slice(0, 90);
  // No readable name in the path (a bare share link). Returning '' lets the
  // caller prefer the user's own words instead of naming the idea "Instagram".
  return '';
}

const TYPE_WORDS: Record<InspirationType, string[]> = {
  food: ['restaurant', 'restaurante', 'cafe', 'café', 'coffee', 'bar', 'pizzeria', 'pizza', 'pasta', 'trattoria', 'osteria', 'bistro', 'bakery', 'padaria', 'brunch', 'dinner', 'lunch', 'jantar', 'almoço', 'comida', 'food', 'wine', 'vinho', 'sushi', 'ramen', 'taco', 'burger', 'steak', 'seafood', 'tapas', 'gelato', 'ice cream'],
  stay: ['hotel', 'hostel', 'airbnb', 'villa', 'resort', 'riad', 'apartment', 'apartamento', 'pousada', 'hospedagem', 'stay', 'casa', 'loft', 'bnb', 'checkin', 'check-in'],
  activity: ['museum', 'museu', 'tour', 'hike', 'hiking', 'trail', 'trilha', 'beach', 'praia', 'park', 'parque', 'temple', 'templo', 'gallery', 'galeria', 'experience', 'show', 'concert', 'surf', 'diving', 'mergulho', 'kayak', 'spa', 'passeio', 'walk', 'boat', 'barco', 'ski', 'festival', 'viewpoint', 'miradouro'],
  place: ['place', 'square', 'praça', 'monument', 'monumento', 'castle', 'castelo', 'church', 'igreja', 'market', 'mercado', 'neighborhood', 'bairro', 'street', 'rua', 'district'],
  other: [],
};

const TYPE_TAG: Record<InspirationType, string> = {
  food: 'food', stay: 'stay', activity: 'activity', place: 'place', other: 'idea',
};

export function inferInspirationType(text: unknown): InspirationType {
  const hay = (typeof text === 'string' ? text : '').toLowerCase();
  if (!hay) return 'place';
  let bestType: InspirationType = 'place';
  let bestHits = 0;
  (Object.keys(TYPE_WORDS) as InspirationType[]).forEach((type) => {
    const hits = TYPE_WORDS[type].filter((w) => hay.includes(w)).length;
    if (hits > bestHits) { bestHits = hits; bestType = type; }
  });
  return bestHits ? bestType : 'place';
}

// Hashtags the user wrote plus the dictionary words the text matched.
export function extractTags(text: unknown, max = 6): string[] {
  const hay = typeof text === 'string' ? text : '';
  const tags: string[] = [];
  const push = (v: string) => {
    const tag = v.trim().toLowerCase();
    if (tag && !tags.includes(tag) && tags.length < max) tags.push(tag);
  };
  (hay.match(/#[\p{L}\p{N}_-]+/gu) || []).forEach((m) => push(m.slice(1)));
  const lower = hay.toLowerCase();
  (Object.keys(TYPE_WORDS) as InspirationType[]).forEach((type) => {
    TYPE_WORDS[type].forEach((w) => { if (lower.includes(w)) push(w); });
  });
  return tags;
}

export function normalizeTitleForMatch(value: unknown): string {
  return (typeof value === 'string' ? value : '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !['the', 'and', 'for', 'com', 'www', 'dos', 'das', 'del', 'della'].includes(w))
    .join(' ');
}

// Token overlap ≥ 0.6 counts as the same idea. Deliberately conservative: two
// different restaurants in the same city rarely share 60% of their words.
export function titlesMatch(a: unknown, b: unknown): boolean {
  const ta = new Set(normalizeTitleForMatch(a).split(' ').filter(Boolean));
  const tb = new Set(normalizeTitleForMatch(b).split(' ').filter(Boolean));
  if (!ta.size || !tb.size) return false;
  let shared = 0;
  ta.forEach((w) => { if (tb.has(w)) shared += 1; });
  return shared / Math.min(ta.size, tb.size) >= 0.6;
}

export type InspirationDraft = {
  source: 'link' | 'text' | 'place' | 'manual';
  source_url: string;
  canonical_url: string;
  source_label: string;
  title: string;
  type: InspirationType;
  tags: string[];
  notes: string;
  confidence: number;
  status: 'parsed' | 'needs_review' | 'failed';
  location: any | null;
};

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function titleFromText(text: string): string {
  const withoutUrls = text.replace(/https?:\/\/\S+/gi, ' ').replace(/\s+/g, ' ').trim();
  if (!withoutUrls) return '';
  const firstLine = withoutUrls.split(/[\n.!?]/)[0].trim();
  const base = firstLine.length >= 3 ? firstLine : withoutUrls;
  return base.slice(0, 90);
}

// Turn whatever the user gave us into one normalized idea. No network, no DB.
export function normalizeInspirationInput(input: any): InspirationDraft {
  const rawUrl = cleanText(input?.url);
  const text = cleanText(input?.text);
  const notes = cleanText(input?.notes);
  const picked = input?.place && typeof input.place === 'object' ? input.place : null;
  const explicitTitle = cleanText(input?.title);

  const url = rawUrl || extractFirstUrl(text);
  const canonical = canonicalizeUrl(url);
  const urlTitle = url ? deriveTitleFromUrl(url) : '';
  const textTitle = titleFromText(text);

  let source: InspirationDraft['source'] = 'manual';
  if (picked) source = 'place';
  else if (url) source = 'link';
  else if (text) source = 'text';

  // Order matters: a picked place or typed title always wins; a link's own
  // slug comes next; the user's pasted sentence is the last real name. A note
  // is a better name than a bare share code, so notes fill in when the link
  // carries no readable title.
  const notesTitle = titleFromText(notes);
  const fallbackLabel = sourceLabelForUrl(url);
  const title = cleanText(picked?.name) || explicitTitle || urlTitle || textTitle || notesTitle
    || (fallbackLabel ? fallbackLabel.charAt(0).toUpperCase() + fallbackLabel.slice(1) : '');

  if (!title) {
    return {
      source, source_url: url, canonical_url: canonical,
      source_label: sourceLabelForUrl(url), title: '', type: 'other', tags: [],
      notes, confidence: 0, status: 'failed', location: null,
    };
  }

  const haystack = [title, text, notes, url].filter(Boolean).join(' ');
  // A kind the user picked in the form always wins over the inferred one.
  const explicitType = ['place', 'food', 'stay', 'activity', 'other'].includes(input?.type) ? input.type : '';
  const inferred = picked?.name
    ? inferInspirationType([title, text, notes].join(' '))
    : inferInspirationType(haystack);
  const type: InspirationType = (explicitType || inferred) as InspirationType;
  const tags = extractTags(haystack);

  const location = picked
    ? sanitizePlace({
      place_id: picked.place_id, name: picked.name, address: picked.address,
      lat: picked.lat, lng: picked.lng, country: picked.country,
      country_alpha3: picked.country_alpha3, city: picked.city, tz: picked.tz,
    })
    : null;

  // Confidence: a real picked place is certain; a recognized share host or a
  // typed sentence is plausible; a bare unknown link is a hint, not a fact.
  let confidence = 0.35;
  if (picked?.place_id) confidence = 0.95;
  else if (url) confidence = 0.6;
  else if (text) confidence = 0.45;
  if (!picked && tags.length) confidence = Math.min(0.7, confidence + 0.1);

  return {
    source,
    source_url: url,
    canonical_url: canonical,
    source_label: sourceLabelForUrl(url) || (picked ? 'google maps' : ''),
    title: title.slice(0, 140),
    type,
    tags: tags.length ? tags : [TYPE_TAG[type]],
    notes,
    confidence,
    // A place is what makes an idea actionable. Without one the idea is still
    // saved and votable, but it is honestly marked "needs review" until a
    // location is attached (picking a place, or a confident search match).
    status: location ? 'parsed' : 'needs_review',
    location,
  };
}

// An existing idea that already represents this draft, or null.
export function findDuplicate(draft: any, existing: any[]): any | null {
  const canonical = draft?.canonical_url || '';
  const placeId = draft?.location?.place_id || '';
  const city = (draft?.location?.city || '').toLowerCase();
  for (const item of existing || []) {
    if (canonical && item?.canonical_url && item.canonical_url === canonical) return item;
    if (placeId && item?.location?.place_id && item.location.place_id === placeId) return item;
    if (item?.status === 'filed') continue;
    if (!titlesMatch(draft?.title, item?.title)) continue;
    const itemCity = (item?.location?.city || '').toLowerCase();
    if (!city || !itemCity || city === itemCity) return item;
  }
  return null;
}

export const READY_MIN_UP = 2;

export type VoteSummary = {
  up: number;
  down: number;
  score: number;
  myVote: VoteValue;
  consensus: 'none' | 'promising' | 'ready' | 'rejected';
  upUserIds: string[];
  downUserIds: string[];
};

function uniqIds(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((v) => typeof v === 'string' && v))] : [];
}

export function voteSummary(item: any, userId = ''): VoteSummary {
  const upUserIds = uniqIds(item?.vote_up_user_ids);
  const downUserIds = uniqIds(item?.vote_down_user_ids);
  const score = upUserIds.length - downUserIds.length;
  const myVote: VoteValue = userId && upUserIds.includes(userId) ? 'up'
    : userId && downUserIds.includes(userId) ? 'down' : 'none';
  const consensus = !upUserIds.length && !downUserIds.length ? 'none'
    : downUserIds.length > upUserIds.length ? 'rejected'
      : upUserIds.length >= READY_MIN_UP && score >= 2 ? 'ready'
        : 'promising';
  return { up: upUserIds.length, down: downUserIds.length, score, myVote, consensus, upUserIds, downUserIds };
}

// The next vote arrays for this user. Toggle-safe: voting the same value again
// clears it, and a user can never sit in both arrays at once.
export function nextVoteState(item: any, userId: string, vote: VoteValue) {
  const up = uniqIds(item?.vote_up_user_ids).filter((id) => id !== userId);
  const down = uniqIds(item?.vote_down_user_ids).filter((id) => id !== userId);
  const current: VoteValue = uniqIds(item?.vote_up_user_ids).includes(userId) ? 'up'
    : uniqIds(item?.vote_down_user_ids).includes(userId) ? 'down' : 'none';
  const target: VoteValue = vote === current ? 'none' : vote;
  if (target === 'up') up.push(userId);
  if (target === 'down') down.push(userId);
  return { vote_up_user_ids: up, vote_down_user_ids: down, applied: target };
}

export function defaultJourneyType(type: unknown): string {
  if (type === 'stay') return 'hotel';
  if (type === 'food' || type === 'activity' || type === 'place') return 'activity';
  return 'other';
}

// Map an idea onto the SAME payload the journey form sends, so an idea filed
// into the itinerary is indistinguishable from a hand-entered segment.
export function buildJourneyPayloadFromInspiration(item: any, opts: { type?: string; startDatetime?: string; endDatetime?: string } = {}) {
  const journeyType = opts.type ? normalizeItemType(opts.type) : defaultJourneyType(item?.type);
  const loc = item?.location || {};
  const place = sanitizePlace({
    place_id: loc.place_id,
    name: loc.name || item?.title,
    address: loc.address,
    lat: loc.lat,
    lng: loc.lng,
    country: loc.country,
    city: loc.city,
    tz: loc.tz,
  });
  // The cost hint the source carried ("€ 45 por pessoa") travels with the
  // segment, because the journey item has no price field of its own.
  const notes = [
    item?.notes,
    item?.extracted_cost ? `Custo: ${item.extracted_cost}` : '',
    item?.source_url,
  ].filter(Boolean).join('\n');
  return buildStandardItemPayload({
    type: journeyType,
    title: item?.title,
    start_datetime: opts.startDatetime,
    end_datetime: opts.endDatetime,
    location_name: loc.name || item?.title,
    place,
    notes,
  });
}