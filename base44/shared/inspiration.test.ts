// Deno tests for the Inspiration Inbox core (`deno test base44/shared`).
// No network, no DB: canonicalization, title/type/tag inference, dedupe,
// voting and the journey-item mapping are all pure functions.
const test = (globalThis as any).test || (globalThis as any).Deno.test;
import assert from 'node:assert/strict';
import {
  canonicalizeUrl,
  deriveTitleFromUrl,
  inferInspirationType,
  extractTags,
  findDuplicate,
  normalizeInspirationInput,
  nextVoteState,
  voteSummary,
  defaultJourneyType,
  buildJourneyPayloadFromInspiration,
} from './inspiration.ts';

test('canonicalizeUrl drops tracking params, www and the hash', () => {
  assert.equal(
    canonicalizeUrl('https://www.Instagram.com/p/ABC123/?igshid=xyz&utm_source=copy#frag'),
    'instagram.com/p/ABC123',
  );
  // meaningful params survive, sorted
  assert.equal(canonicalizeUrl('https://youtube.com/watch?b=2&a=1'), 'youtube.com/watch?a=1&b=2');
  assert.equal(canonicalizeUrl('not a url'), '');
  assert.equal(canonicalizeUrl('ftp://example.com/x'), '');
});

test('deriveTitleFromUrl reads the real name out of a link', () => {
  assert.equal(
    deriveTitleFromUrl('https://www.google.com/maps/place/Colosseum,+Piazza+del+Colosseo,+1,+Roma/@41.89,12.49,17z'),
    'Colosseum',
  );
  assert.equal(deriveTitleFromUrl('https://www.booking.com/hotel/it/hotel-artemide.html?aid=1'), 'Hotel artemide');
  // a bare share link has no name — the caller prefers the user's own words
  assert.equal(deriveTitleFromUrl('https://www.instagram.com/p/CxYz123/'), '');
});

test('type and tags come from the words, not the host', () => {
  assert.equal(inferInspirationType('Dinner at a small trattoria'), 'food');
  assert.equal(inferInspirationType('Airbnb villa with a pool'), 'stay');
  assert.equal(inferInspirationType('Museum tour on Sunday'), 'activity');
  assert.equal(inferInspirationType('somewhere nice'), 'place');
  const tags = extractTags('#rome best pasta in the city');
  assert.ok(tags.includes('rome'));
  assert.ok(tags.includes('pasta'));
});

test('a link with only notes is named by the notes and needs review', () => {
  const draft = normalizeInspirationInput({
    url: 'https://www.instagram.com/p/CxYz123/?igshid=abc',
    notes: 'Best pasta in Trastevere, go early',
  });
  assert.equal(draft.title, 'Best pasta in Trastevere, go early');
  assert.equal(draft.source, 'link');
  assert.equal(draft.source_label, 'instagram');
  assert.equal(draft.type, 'food');
  assert.equal(draft.status, 'needs_review');
  assert.equal(draft.confidence, 0.7);
});

test('a picked place is parsed with its coordinates', () => {
  const draft = normalizeInspirationInput({
    place: { place_id: 'p1', name: 'Osteria Francescana', address: 'Modena', lat: 44.6, lng: 10.9, city: 'Modena' },
  });
  assert.equal(draft.title, 'Osteria Francescana');
  assert.equal(draft.status, 'parsed');
  assert.equal(draft.location.place_id, 'p1');
  assert.equal(draft.confidence, 0.95);
});

test('empty input fails honestly', () => {
  assert.equal(normalizeInspirationInput({}).status, 'failed');
  assert.equal(normalizeInspirationInput({ notes: '   ' }).status, 'failed');
});

test('duplicates are caught by URL, place id and fuzzy title', () => {
  const existing = [
    { id: 'a', canonical_url: 'instagram.com/p/abc', title: 'Pasta place', location: { city: 'Rome' } },
    { id: 'b', canonical_url: 'maps/x', title: 'Osteria', location: { place_id: 'p1', city: 'Modena' } },
    { id: 'c', canonical_url: 'other', title: 'Sunset Beach Bar', location: { city: 'Lisbon' } },
  ];
  assert.equal(findDuplicate({ canonical_url: 'instagram.com/p/abc', title: 'x' }, existing).id, 'a');
  assert.equal(findDuplicate({ canonical_url: 'new', title: 'y', location: { place_id: 'p1' } }, existing).id, 'b');
  // same name, same city (accent/case insensitive)
  assert.equal(findDuplicate({ canonical_url: 'z', title: 'sunset beach bar', location: { city: 'Lisbon' } }, existing).id, 'c');
  // same name in another city is a different place
  assert.equal(findDuplicate({ canonical_url: 'q', title: 'Sunset Beach Bar', location: { city: 'Porto' } }, existing), null);
  // filed items never absorb a new idea by title alone
  const filed = [{ id: 'f', canonical_url: 'f', title: 'Sushi', status: 'filed', location: { city: 'Rome' } }];
  assert.equal(findDuplicate({ canonical_url: 'g', title: 'Sushi', location: { city: 'Rome' } }, filed), null);
});

test('votes are toggle-safe and never conflict', () => {
  assert.deepEqual(nextVoteState({}, 'u1', 'up'), { vote_up_user_ids: ['u1'], vote_down_user_ids: [], applied: 'up' });
  assert.deepEqual(
    nextVoteState({ vote_up_user_ids: ['u1', 'u2'] }, 'u1', 'down'),
    { vote_up_user_ids: ['u2'], vote_down_user_ids: ['u1'], applied: 'down' },
  );
  assert.deepEqual(
    nextVoteState({ vote_up_user_ids: ['u1'] }, 'u1', 'up'),
    { vote_up_user_ids: [], vote_down_user_ids: [], applied: 'none' },
  );
});

test('consensus reaches ready at two keeps with a lead', () => {
  assert.equal(voteSummary({}).consensus, 'none');
  assert.equal(voteSummary({ vote_up_user_ids: ['a'] }).consensus, 'promising');
  assert.equal(voteSummary({ vote_up_user_ids: ['a', 'b'] }).consensus, 'ready');
  assert.equal(voteSummary({ vote_up_user_ids: ['a'], vote_down_user_ids: ['b', 'c'] }).consensus, 'rejected');
  assert.equal(voteSummary({ vote_up_user_ids: ['a', 'b'] }, 'b').myVote, 'up');
});

test('an idea maps onto the standard journey payload', () => {
  const idea = {
    title: 'Osteria Francescana',
    type: 'food',
    notes: 'Book ahead',
    source_url: 'https://example.com/x',
    location: { place_id: 'p1', name: 'Osteria Francescana', lat: 44.6, lng: 10.9, city: 'Modena' },
  };
  const payload = buildJourneyPayloadFromInspiration(idea, { startDatetime: '2026-05-03T15:00:00.000Z' });
  assert.equal(payload.type, 'activity');
  assert.equal(payload.title, 'Osteria Francescana');
  assert.equal(payload.start_datetime, '2026-05-03T15:00:00.000Z');
  assert.equal(payload.location_name, 'Osteria Francescana');
  assert.equal(payload.place.place_id, 'p1');
  assert.ok(payload.notes.includes('Book ahead'));
  assert.ok(payload.notes.includes('https://example.com/x'));
  // a stay becomes a hotel segment, and the caller can override the type
  assert.equal(buildJourneyPayloadFromInspiration({ ...idea, type: 'stay' }).type, 'hotel');
  assert.equal(buildJourneyPayloadFromInspiration(idea, { type: 'other' }).type, 'other');
});

test('canonicalization is stable for the same link shared twice', () => {
  const a = canonicalizeUrl('https://WWW.Example.com/path/?utm_source=a&id=7#top');
  const b = canonicalizeUrl('https://example.com/path?id=7&fbclid=z');
  assert.equal(a, b);
  // a trailing slash and a bare query marker never split one idea in two
  assert.equal(canonicalizeUrl('https://example.com/path/'), canonicalizeUrl('https://example.com/path'));
  assert.equal(canonicalizeUrl('https://example.com/path?'), canonicalizeUrl('https://example.com/path'));
});

test('pasted text is named by its first sentence and needs review', () => {
  const draft = normalizeInspirationInput({ text: 'Dinner at Trattoria da Enzo, go before 8pm' });
  assert.equal(draft.source, 'text');
  assert.equal(draft.title, 'Dinner at Trattoria da Enzo, go before 8pm');
  assert.equal(draft.type, 'food');
  assert.equal(draft.status, 'needs_review');
  assert.equal(draft.location, null);
  assert.ok(draft.confidence > 0.4);
  // the kind the reader picked wins over the guess
  assert.equal(normalizeInspirationInput({ text: 'Trattoria da Enzo', type: 'stay' }).type, 'stay');
});

test('duplicate titles ignore case, accents and extra spaces', () => {
  const existing = [
    { id: 'x', canonical_url: 'u', title: 'Sunset  Beach Bar', location: { city: 'Lisbon' } },
    { id: 'y', canonical_url: 'v', title: 'Café Central', location: { city: 'Vienna' } },
  ];
  assert.equal(findDuplicate({ title: 'sunset beach bar', location: { city: 'lisbon' } }, existing)?.id, 'x');
  assert.equal(findDuplicate({ title: 'cafe central', location: { city: 'Vienna' } }, existing)?.id, 'y');
  // a genuinely different place in the same city stays separate
  assert.equal(findDuplicate({ title: 'Harbour Oyster House', location: { city: 'Lisbon' } }, existing), null);
});

test('a pass can be turned into a keep without leaving a conflict', () => {
  const next = nextVoteState({ vote_down_user_ids: ['u1', 'u2'] }, 'u1', 'up');
  assert.deepEqual(next.vote_up_user_ids, ['u1']);
  assert.deepEqual(next.vote_down_user_ids, ['u2']);
  assert.equal(next.applied, 'up');
});

test('every idea kind maps onto a real journey type', () => {
  assert.equal(defaultJourneyType('stay'), 'hotel');
  assert.equal(defaultJourneyType('food'), 'activity');
  assert.equal(defaultJourneyType('place'), 'activity');
  assert.equal(defaultJourneyType('other'), 'other');
  assert.equal(defaultJourneyType(undefined), 'other');
});

test('a price the source carried travels into the segment notes', () => {
  const payload = buildJourneyPayloadFromInspiration({
    title: 'Sunset hike',
    type: 'activity',
    extracted_cost: '€ 45',
    source_url: 'https://instagram.com/reel/CxYz123',
  });
  assert.ok(payload.notes.includes('Custo: € 45'));
  assert.ok(payload.notes.includes('https://instagram.com/reel/CxYz123'));
  // no cost, no empty line
  const bare = buildJourneyPayloadFromInspiration({ title: 'Walk', type: 'activity' });
  assert.ok(!bare.notes);
});

test('an idea with no location still files, without inventing a place', () => {
  const payload = buildJourneyPayloadFromInspiration({ title: 'Sunset at the pier', type: 'place' });
  assert.equal(payload.title, 'Sunset at the pier');
  assert.equal(payload.type, 'activity');
  assert.equal(payload.location_name, 'Sunset at the pier');
  // a name is all we have: no coordinates are invented for it
  assert.equal(payload.place?.lat, undefined);
  assert.equal(payload.start_datetime, undefined);
});