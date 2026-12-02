// Social-source trip inspiration — the pure source layer of the import pipeline.
//
// Turns whatever the group shares (an Instagram reel, a TikTok, a YouTube short,
// a blog post, a booking page, a plain note) into one previewable shape:
// platform, canonical URL, title, author/thumbnail when the platform's public
// oEmbed endpoint answers, plus cost / location / date hints and a category.
//
// Deliberately NOT scraping: only the URL and the text the user pasted, plus
// the public oEmbed endpoints YouTube and TikTok publish for embedding. No HTML
// fetch, no selectors to rot.

import {
  canonicalizeUrl,
  extractFirstUrl,
  inferInspirationType,
  normalizeInspirationInput,
} from './inspiration.ts';

export type SourcePlatform = 'instagram' | 'tiktok' | 'youtube' | 'pinterest' | 'maps' | 'web' | 'other';
export type SourceMediaType = 'reel' | 'post' | 'video' | 'short' | 'pin' | 'place' | 'link';
export type SourceCategory = 'food' | 'stay' | 'attraction' | 'transport' | 'activity';
export type SourceKind = 'link' | 'text' | 'place' | 'manual';

export type SourcePreview = {
  source_kind: SourceKind;
  source_url: string;
  canonical_url: string;
  platform: SourcePlatform;
  media_type: SourceMediaType;
  is_social: boolean;
  host: string;
  needs_resolve: boolean;
  title: string;
  title_from_user: boolean;
  author: string;
  thumbnail: string;
  caption: string;
  cost: string;
  location_hint: string;
  date_hint: string;
  category: SourceCategory;
  type: 'place' | 'food' | 'stay' | 'activity' | 'other';
  tags: string[];
  notes: string;
  location: any | null;
  confidence: number;
  status: 'parsed' | 'needs_review' | 'failed';
  error: '' | 'empty' | 'invalid_url' | 'no_title';
};

export type SourceDetection = {
  platform: SourcePlatform;
  mediaType: SourceMediaType;
  isSocial: boolean;
  needsResolve: boolean;
  host: string;
};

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

// A pasted "instagram.com/reel/x" has no scheme but is still a link. Anything
// with spaces or without a dot is left alone so a sentence is never turned into
// a URL by accident.
export function withScheme(value: unknown): string {
  const v = typeof value === 'string' ? value.trim() : '';
  if (!v) return '';
  if (/^https?:\/\//i.test(v)) return v;
  if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(v)) return `https://${v}`;
  return v;
}

const SHORT_HOSTS: RegExp[] = [
  /^vm\.tiktok\.com$/,
  /^vt\.tiktok\.com$/,
  /^instagr\.am$/,
  /^fb\.watch$/,
];

export function detectSource(rawUrl: unknown): SourceDetection {
  const u = parseHttpUrl(rawUrl);
  if (!u) return { platform: 'other', mediaType: 'link', isSocial: false, needsResolve: false, host: '' };
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const path = u.pathname;
  const needsResolve = SHORT_HOSTS.some((re) => re.test(host));

  if (/instagram\.com$|instagr\.am$/.test(host)) {
    const mediaType: SourceMediaType = /\/reels?\//i.test(path) ? 'reel'
      : /\/tv\//i.test(path) ? 'video'
        : /\/p\//i.test(path) ? 'post' : 'link';
    return { platform: 'instagram', mediaType, isSocial: true, needsResolve, host };
  }
  if (/tiktok\.com$/.test(host)) {
    return { platform: 'tiktok', mediaType: 'video', isSocial: true, needsResolve, host };
  }
  if (/youtube\.com$|youtu\.be$|youtube-nocookie\.com$/.test(host)) {
    const mediaType: SourceMediaType = /\/shorts\//i.test(path) ? 'short' : 'video';
    return { platform: 'youtube', mediaType, isSocial: true, needsResolve: false, host };
  }
  if (/pinterest\.[a-z.]+$|pin\.it$/.test(host)) {
    return { platform: 'pinterest', mediaType: 'pin', isSocial: true, needsResolve: false, host };
  }
  if (/^(maps\.)?(google\.[a-z.]+|goo\.gl)$/.test(host) || /maps\.app\.goo\.gl$/.test(host)) {
    return { platform: 'maps', mediaType: 'place', isSocial: false, needsResolve: false, host };
  }
  if (needsResolve) return { platform: 'web', mediaType: 'link', isSocial: false, needsResolve, host };
  return { platform: 'web', mediaType: 'link', isSocial: false, needsResolve: false, host };
}

function youtubeId(u: URL): string {
  if (/youtu\.be$/.test(u.hostname.toLowerCase())) return u.pathname.split('/').filter(Boolean)[0] || '';
  const v = u.searchParams.get('v');
  if (v) return v;
  const m = u.pathname.match(/\/(?:shorts|embed|live)\/([\w-]{6,})/);
  return m ? m[1] : '';
}

// The SAME content shared from two places must collapse to one canonical key:
// youtu.be/X, youtube.com/shorts/X and youtube.com/watch?v=X are one video.
export function canonicalSourceUrl(rawUrl: unknown, detection?: SourceDetection): string {
  const u = parseHttpUrl(rawUrl);
  if (!u) return '';
  const det = detection || detectSource(rawUrl);
  if (det.platform === 'youtube') {
    const id = youtubeId(u);
    if (id) return `youtube.com/watch?v=${id}`;
  }
  if (det.platform === 'instagram') {
    const m = u.pathname.match(/\/(?:reels?|p|tv)\/([A-Za-z0-9_-]+)/);
    if (m) return `instagram.com/reel/${m[1]}`;
  }
  if (det.platform === 'tiktok') {
    const id = u.pathname.match(/\/video\/(\d+)/);
    const user = u.pathname.match(/^\/@([\w.-]+)/);
    if (id && user) return `tiktok.com/@${user[1].toLowerCase()}/video/${id[1]}`;
  }
  if (det.platform === 'pinterest') {
    const m = u.pathname.match(/\/pin\/(\d+)/);
    if (m) return `pinterest.com/pin/${m[1]}`;
  }
  return canonicalizeUrl(rawUrl);
}

function normalizeAmount(raw: string): string {
  const cleaned = raw
    .replace(/\.(?=\d{3}\b)/g, '')
    .replace(/,(\d{2})$/, '.$1')
    .replace(/[^\d.]/g, '');
  const n = Number.parseFloat(cleaned);
  if (!Number.isFinite(n) || n <= 0) return '';
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.00$/, '');
}

// "€45 por pessoa", "R$ 1.200", "around 80 USD" → "€ 45" / "R$ 1200" / "USD 80".
// A range keeps the second figure so "40-60 EUR" reads as "EUR 40-60".
export function extractCostHint(text: unknown): string {
  const s = typeof text === 'string' ? text : '';
  if (!s) return '';
  const symbol = s.match(/(US\$|R\$|\$|€|£)\s?(\d[\d.,]*)(?:\s?[-–]\s?(?:US\$|R\$|\$|€|£)?\s?(\d[\d.,]*))?/);
  if (symbol) {
    const first = normalizeAmount(symbol[2]);
    const second = symbol[3] ? normalizeAmount(symbol[3]) : '';
    if (first) return `${symbol[1]} ${first}${second ? `-${second}` : ''}`;
  }
  const code = s.match(/(\d[\d.,]*)(?:\s?[-–]\s?(\d[\d.,]*))?\s?(USD|EUR|BRL|GBP|euros?|dollars?|reais|pounds?)\b/i);
  if (code) {
    const first = normalizeAmount(code[1]);
    const second = code[2] ? normalizeAmount(code[2]) : '';
    const cur = /usd|dollar/i.test(code[3]) ? 'USD'
      : /eur|euro/i.test(code[3]) ? 'EUR'
        : /brl|reais|real/i.test(code[3]) ? 'BRL' : 'GBP';
    if (first) return `${cur} ${first}${second ? `-${second}` : ''}`;
  }
  return '';
}

// "Best pasta in Trastevere, Rome" → "Trastevere, Rome". Capitalized
// "Place, Place" pairs only, so an ordinary sentence never invents a city.
export function extractLocationHint(text: unknown): string {
  const s = typeof text === 'string' ? text : '';
  if (!s) return '';
  const m = s.match(/\b([A-ZÀ-ÖØ-Þ][\p{L}'’-]{2,}(?:\s[A-ZÀ-ÖØ-Þ][\p{L}'’-]{2,})?),\s*([A-ZÀ-ÖØ-Þ][\p{L}'’-]{2,})/u);
  return m ? `${m[1]}, ${m[2]}`.slice(0, 80) : '';
}

// Only an explicit calendar date counts: ISO (2026-05-03) or dd/mm/yyyy.
// Never a guessed month name — a wrong day in the itinerary is worse than none.
export function extractDateHint(text: unknown): string {
  const s = typeof text === 'string' ? text : '';
  if (!s) return '';
  const iso = s.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = s.match(/\b(\d{1,2})[/.](\d{1,2})[/.](20\d{2})\b/);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    return `${dmy[3]}-${month}-${day}`;
  }
  return '';
}

const CATEGORY_WORDS: Record<SourceCategory, string[]> = {
  food: ['restaurant', 'restaurante', 'cafe', 'café', 'coffee', 'bar', 'pizzeria', 'pizza', 'pasta', 'trattoria', 'osteria', 'bistro', 'bakery', 'padaria', 'brunch', 'dinner', 'lunch', 'jantar', 'almoço', 'comida', 'food', 'wine', 'vinho', 'sushi', 'ramen', 'taco', 'burger', 'steak', 'seafood', 'tapas', 'gelato', 'ice cream', 'menu'],
  stay: ['hotel', 'hostel', 'airbnb', 'villa', 'resort', 'riad', 'apartment', 'apartamento', 'pousada', 'hospedagem', 'stay', 'loft', 'bnb', 'checkin', 'check-in', 'quarto', 'room'],
  transport: ['train', 'trem', 'flight', 'voo', 'airline', 'car rental', 'aluguel de carro', 'rent a car', 'transfer', 'ferry', 'balsa', 'tuk', 'metro', 'metrô', 'bus', 'ônibus', 'onibus', 'ticket', 'passagem'],
  attraction: ['museum', 'museu', 'monument', 'monumento', 'castle', 'castelo', 'church', 'igreja', 'temple', 'templo', 'gallery', 'galeria', 'viewpoint', 'miradouro', 'square', 'praça', 'market', 'mercado', 'landmark', 'ruins', 'ruínas'],
  activity: ['tour', 'hike', 'hiking', 'trail', 'trilha', 'beach', 'praia', 'park', 'parque', 'experience', 'show', 'concert', 'surf', 'diving', 'mergulho', 'kayak', 'spa', 'passeio', 'walk', 'boat', 'barco', 'ski', 'festival', 'class', 'aula'],
};

export function inferCategory(text: unknown, fallback: SourceCategory = 'activity'): SourceCategory {
  const hay = (typeof text === 'string' ? text : '').toLowerCase();
  if (!hay) return fallback;
  let best: SourceCategory = fallback;
  let bestHits = 0;
  (Object.keys(CATEGORY_WORDS) as SourceCategory[]).forEach((cat) => {
    const hits = CATEGORY_WORDS[cat].filter((w) => hay.includes(w)).length;
    if (hits > bestHits) { bestHits = hits; best = cat; }
  });
  return bestHits ? best : fallback;
}

// The idea's stored kind, derived from the category. `attraction` is a place and
// `transport` is not a bookable stay/meal, so it lands on "other" (the journey
// type the sender picks when filing it).
export function typeForCategory(category: SourceCategory): 'place' | 'food' | 'stay' | 'activity' | 'other' {
  if (category === 'food') return 'food';
  if (category === 'stay') return 'stay';
  if (category === 'attraction') return 'place';
  if (category === 'transport') return 'other';
  return 'activity';
}

export const PLATFORM_LABEL: Record<SourcePlatform, string> = {
  instagram: 'Instagram',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  pinterest: 'Pinterest',
  maps: 'Google Maps',
  web: 'Web',
  other: 'Link',
};

// One pass from raw input to a previewable idea. No network, no DB.
export function buildSourcePreview(input: any = {}): SourcePreview {
  const rawUrl = withScheme(input?.url);
  const text = typeof input?.text === 'string' ? input.text.trim() : '';
  const notes = typeof input?.notes === 'string' ? input.notes.trim() : '';
  const explicitTitle = typeof input?.title === 'string' ? input.title.trim() : '';
  const picked = input?.place && typeof input.place === 'object' ? input.place : null;

  const url = rawUrl || extractFirstUrl(text);
  const base = normalizeInspirationInput({ ...input, url });
  const detection = detectSource(url);
  const canonical = canonicalSourceUrl(url, detection) || base.canonical_url;
  const haystack = [base.title, text, notes, picked?.name, picked?.address].filter(Boolean).join(' ');
  const category = inferCategory(haystack, 'activity');

  let error: SourcePreview['error'] = '';
  if (!url && !text && !notes && !picked && !explicitTitle) error = 'empty';
  else if (rawUrl && !canonical) error = 'invalid_url';
  else if (base.status === 'failed' || !base.title) error = 'no_title';

  const failed = error !== '';
  return {
    source_kind: base.source,
    source_url: base.source_url,
    canonical_url: canonical,
    platform: detection.platform,
    media_type: detection.mediaType,
    is_social: detection.isSocial,
    host: detection.host,
    needs_resolve: detection.needsResolve,
    title: failed ? '' : base.title,
    title_from_user: !!explicitTitle || !!picked?.name,
    author: '',
    thumbnail: '',
    caption: '',
    cost: extractCostHint([text, notes].join(' ')),
    location_hint: extractLocationHint([text, notes].join(' ')),
    date_hint: extractDateHint([text, notes].join(' ')),
    category,
    type: explicitTitle || picked ? base.type : typeForCategory(category),
    tags: base.tags || [],
    notes,
    location: base.location || null,
    confidence: base.confidence,
    status: failed ? 'failed' : base.status,
    error,
  };
}

// Public embed endpoints. YouTube and TikTok both publish these for embedding,
// which is exactly the metadata a link preview needs — no scraping involved.
const OEMBED_URL: Partial<Record<SourcePlatform, (url: string) => string>> = {
  youtube: (u) => `https://www.youtube.com/oembed?url=${encodeURIComponent(u)}&format=json`,
  tiktok: (u) => `https://www.tiktok.com/oembed?url=${encodeURIComponent(u)}`,
};

// Best effort: a provider miss (blocked, offline, removed video) keeps the
// preview the URL itself gave us. It never fails the import.
export async function enrichWithOEmbed(
  preview: SourcePreview,
  opts: { timeoutMs?: number } = {},
): Promise<SourcePreview> {
  const build = OEMBED_URL[preview.platform];
  if (!build || !preview.source_url || preview.error) return preview;
  const timeoutMs = opts.timeoutMs ?? 3500;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(build(preview.source_url), {
      signal: controller.signal,
      headers: { accept: 'application/json' },
    });
    if (!res.ok) return preview;
    const data = await res.json().catch(() => null);
    if (!data) return preview;
    const oTitle = typeof data.title === 'string' ? data.title.trim() : '';
    const author = typeof data.author_name === 'string' ? data.author_name.trim() : '';
    const thumbnail = typeof data.thumbnail_url === 'string' ? data.thumbnail_url : '';
    const caption = typeof data.description === 'string' ? data.description.slice(0, 400) : '';
    const title = !preview.title_from_user && oTitle ? oTitle.slice(0, 140) : preview.title;
    if (!title && !oTitle) return preview;
    return {
      ...preview,
      title: title || oTitle.slice(0, 140),
      author: author || preview.author,
      thumbnail: thumbnail || preview.thumbnail,
      caption: caption || preview.caption,
      // A real title from the platform beats a bare share code: the idea is now
      // readable, which is what confidence means here.
      confidence: Math.max(preview.confidence, oTitle ? 0.8 : 0.6),
    };
  } catch {
    return preview;
  } finally {
    clearTimeout(timer);
  }
}

// Kept for callers that only want the platform badge out of a raw URL.
export function platformForUrl(rawUrl: unknown): SourcePlatform {
  return detectSource(rawUrl).platform;
}

export function inferInspirationTypeFromSource(text: unknown): string {
  return inferInspirationType(text);
}