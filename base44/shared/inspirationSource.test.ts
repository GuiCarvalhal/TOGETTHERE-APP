// Deno tests for the social-source layer (`deno test base44/shared`).
// No network, no DB: platform detection, canonical social URLs, cost/location/
// date hints, category inference and the one-shot preview are pure functions.
const test = (globalThis as any).test || (globalThis as any).Deno.test;
import assert from 'node:assert/strict';
import {
  detectSource,
  canonicalSourceUrl,
  withScheme,
  extractCostHint,
  extractLocationHint,
  extractDateHint,
  inferCategory,
  typeForCategory,
  buildSourcePreview,
} from './inspirationSource.ts';
import { findDuplicate } from './inspiration.ts';

test('the platform is read from the share URL', () => {
  assert.deepEqual(
    (({ platform, mediaType, isSocial }) => ({ platform, mediaType, isSocial }))(
      detectSource('https://www.instagram.com/reel/CxYz123/?igshid=abc'),
    ),
    { platform: 'instagram', mediaType: 'reel', isSocial: true },
  );
  assert.equal(detectSource('https://instagram.com/p/CxYz123/').mediaType, 'post');
  assert.equal(detectSource('https://www.tiktok.com/@luca/video/7234567890').platform, 'tiktok');
  assert.equal(detectSource('https://youtu.be/abc123XYZ').platform, 'youtube');
  assert.equal(detectSource('https://www.youtube.com/shorts/abc123XYZ').mediaType, 'short');
  assert.equal(detectSource('https://www.tripadvisor.com/Restaurant_Review-g187791-d1234').platform, 'web');
  assert.equal(detectSource('https://maps.app.goo.gl/xyz').platform, 'maps');
  // a short host is flagged, never guessed at
  const short = detectSource('https://vm.tiktok.com/ZMabc123/');
  assert.equal(short.platform, 'tiktok');
  assert.equal(short.needsResolve, true);
});

test('a link pasted without a scheme is still a link', () => {
  assert.equal(withScheme('instagram.com/reel/CxYz123'), 'https://instagram.com/reel/CxYz123');
  assert.equal(withScheme('https://a.com/x'), 'https://a.com/x');
  // an ordinary sentence is never turned into a URL
  assert.equal(withScheme('dinner in rome'), 'dinner in rome');
});

test('the same video collapses to one canonical key however it was shared', () => {
  const watch = canonicalSourceUrl('https://www.youtube.com/watch?v=abc123XYZ&utm_source=share');
  const short = canonicalSourceUrl('https://youtu.be/abc123XYZ?si=track');
  const shorts = canonicalSourceUrl('https://www.youtube.com/shorts/abc123XYZ');
  assert.equal(watch, 'youtube.com/watch?v=abc123XYZ');
  assert.equal(short, watch);
  assert.equal(shorts, watch);

  assert.equal(
    canonicalSourceUrl('https://www.instagram.com/reel/CxYz123/?igshid=abc&utm_source=ig'),
    'instagram.com/reel/CxYz123',
  );
  // a post and its reel share the shortcode, so they dedupe against each other
  assert.equal(
    canonicalSourceUrl('https://www.instagram.com/p/CxYz123/'),
    'instagram.com/reel/CxYz123',
  );
  assert.equal(
    canonicalSourceUrl('https://www.tiktok.com/@Luca/video/7234567890?is_from_webapp=1'),
    'tiktok.com/@luca/video/7234567890',
  );
});

test('a price in the caption becomes a cost hint', () => {
  assert.equal(extractCostHint('jantar ~€45 por pessoa'), '€ 45');
  assert.equal(extractCostHint('R$ 1.200 a diária'), 'R$ 1200');
  assert.equal(extractCostHint('around 80 USD'), 'USD 80');
  assert.equal(extractCostHint('40-60 EUR por pessoa'), 'EUR 40-60');
  assert.equal(extractCostHint('no price mentioned'), '');
});

test('a capitalized place pair becomes a location hint', () => {
  assert.equal(extractLocationHint('Best pasta in Trastevere, Rome'), 'Trastevere, Rome');
  assert.equal(extractLocationHint('go early'), '');
});

test('only an explicit calendar date is trusted', () => {
  assert.equal(extractDateHint('booked 2026-05-03'), '2026-05-03');
  assert.equal(extractDateHint('chegamos em 12/03/2026'), '2026-03-12');
  assert.equal(extractDateHint('sometime in March'), '');
});

test('the category comes from the words, then maps to a stored kind', () => {
  assert.equal(inferCategory('romantic hotel with a pool'), 'stay');
  assert.equal(inferCategory('train ticket to Naples'), 'transport');
  assert.equal(inferCategory('museum tour on Sunday'), 'attraction');
  assert.equal(inferCategory('sunset hike'), 'activity');
  assert.equal(inferCategory('dinner at a trattoria'), 'food');
  assert.equal(typeForCategory('attraction'), 'place');
  assert.equal(typeForCategory('transport'), 'other');
  assert.equal(typeForCategory('stay'), 'stay');
});

test('a social link with notes previews as a real idea', () => {
  const preview = buildSourcePreview({
    url: 'https://www.instagram.com/reel/CxYz123/?igshid=abc',
    notes: 'Best pasta in Trastevere, Rome. Around €45 for two.',
  });
  assert.equal(preview.platform, 'instagram');
  assert.equal(preview.is_social, true);
  assert.equal(preview.title, 'Best pasta in Trastevere, Rome. Around €45 for two.');
  assert.equal(preview.category, 'food');
  assert.equal(preview.type, 'food');
  assert.equal(preview.cost, '€ 45');
  assert.equal(preview.location_hint, 'Trastevere, Rome');
  assert.equal(preview.status, 'needs_review');
  assert.equal(preview.error, '');
});

test('preview failures are named, never silent', () => {
  assert.equal(buildSourcePreview({}).error, 'empty');
  assert.equal(buildSourcePreview({ notes: '   ' }).error, 'empty');
  assert.equal(buildSourcePreview({ url: 'not a link at all' }).error, 'invalid_url');
  // a bare reel with nothing else still previews, honestly marked for review
  const bare = buildSourcePreview({ url: 'https://www.instagram.com/reel/CxYz123/' });
  assert.equal(bare.error, '');
  assert.equal(bare.status, 'needs_review');
});

test('a pasted note carries its own date and cost into the preview', () => {
  const preview = buildSourcePreview({ text: 'Dinner at Trattoria da Enzo, Rome on 2026-05-03, ~€45' });
  assert.equal(preview.date_hint, '2026-05-03');
  assert.equal(preview.cost, '€ 45');
  assert.equal(preview.location_hint, 'Enzo, Rome');
  assert.equal(preview.title_from_user, false);
});

test('the same reel shared twice is one idea; a different one is not', () => {
  const existing = [{
    id: 'a',
    canonical_url: canonicalSourceUrl('https://www.instagram.com/reel/CxYz123/'),
    title: 'Pasta in Trastevere',
    location: { city: 'Rome' },
  }];
  const again = buildSourcePreview({
    url: 'https://www.instagram.com/reel/CxYz123/?utm_source=copy&igshid=zzz',
  });
  assert.equal(findDuplicate(again, existing)?.id, 'a');
  const other = buildSourcePreview({ url: 'https://www.instagram.com/reel/Different9/' });
  assert.equal(findDuplicate(other, existing), null);
});