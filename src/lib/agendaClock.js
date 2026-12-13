// ── The calendar's clock ────────────────────────────────────────────────────
// The agenda axis runs on the VIEWER'S own clock (their device timezone),
// because the question a calendar answers is "at what hour do I have to be
// awake" — not "what does the boarding pass say". That is only honest if it is
// stated: the surface labels the zone in effect, and every block still carries
// the item's own place time, so a 09:00 flight in Rome sits at 05:00 for a
// reader in Brazil and says "Roma 09:00" while doing so.
//
// Nothing here converts silently: a time is either the device's (the axis) or a
// place's (the block's second line), and both are labelled.

export function deviceTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

// "America/Sao_Paulo" → "Sao Paulo". The IANA city is the one name a reader
// recognises for their own zone without a translation table.
export function zoneCityName(tz) {
  const parts = String(tz || '').split('/');
  const city = parts[parts.length - 1] || String(tz || '');
  return city.replace(/_/g, ' ');
}

// Minutes from midnight → the reader's own clock notation ("9:00" / "09:00").
export function clockLabel(minutes) {
  const m = Math.max(0, Math.round(minutes || 0));
  const h = Math.floor(m / 60) % 24;
  try {
    return new Date(2000, 0, 1, h, m % 60).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  } catch {
    return `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  }
}

const ROUTE_TYPES = ['flight', 'car', 'train', 'cruise'];

function startPlace(item) {
  if (!item) return null;
  return ROUTE_TYPES.includes(item.type)
    ? (item.from_place || item.place || item.to_place)
    : (item.place || item.from_place || item.to_place);
}

// Country (alpha-2) of the place an item starts in — the second half of the
// journey card's zone label ("CEST-ITA"), so the block speaks the app's language.
export function startPlaceCountry(item) {
  const place = startPlace(item);
  return (place && place.country) || '';
}