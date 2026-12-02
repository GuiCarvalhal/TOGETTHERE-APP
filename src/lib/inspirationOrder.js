// Day-ordering suggestion for an idea being sent to the itinerary.
//
// Pure and testable: given the segments already on a day and the idea's
// coordinates, it names the closest existing stop and proposes a start time
// right after it. The user always keeps the manual override (day, time, type);
// this only pre-fills a sensible slot when the data exists.

export function dayKey(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function haversineKm(a, b) {
  if (!a || !b) return null;
  const lat1 = Number(a.lat);
  const lng1 = Number(a.lng);
  const lat2 = Number(b.lat);
  const lng2 = Number(b.lng);
  if (![lat1, lng1, lat2, lng2].every((n) => Number.isFinite(n))) return null;
  const R = 6371;
  const toRad = (v) => (v * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10;
}

// Segments on one local calendar day, in time order.
export function itemsOnDay(items, day) {
  return (items || [])
    .filter((it) => it && it.start_datetime && dayKey(it.start_datetime) === day)
    .sort((a, b) => new Date(a.start_datetime) - new Date(b.start_datetime));
}

function coordsOf(item) {
  const p = item?.place || item?.to_place || item?.from_place;
  return p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)) ? p : null;
}

function addMinutes(iso, minutes) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const t = new Date(d.getTime() + minutes * 60000);
  return `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
}

// { nearest: { id, title, km } | null, suggestedTime: 'HH:MM' | '' }
export function suggestSlot(dayItems, place) {
  const target = place && Number.isFinite(Number(place.lat)) && Number.isFinite(Number(place.lng)) ? place : null;
  const ordered = (dayItems || []).filter((it) => it?.start_datetime);
  if (!ordered.length) return { nearest: null, suggestedTime: '' };

  let nearest = null;
  if (target) {
    ordered.forEach((it) => {
      const km = haversineKm(target, coordsOf(it));
      if (km == null) return;
      if (!nearest || km < nearest.km) nearest = { id: it.id, title: it.title || '', km };
    });
  }
  const anchor = nearest ? ordered.find((it) => it.id === nearest.id) : ordered[ordered.length - 1];
  const suggestedTime = anchor?.end_datetime
    ? addMinutes(anchor.end_datetime, 60)
    : anchor?.start_datetime ? addMinutes(anchor.start_datetime, 120) : '';
  return { nearest, suggestedTime };
}