// Trip recap: the single source of truth behind the closing summary.
// One model feeds both the personalized e-mail (one per member) and the group
// PDF, so the two can never disagree about the numbers or the route.
//
// Money model: expenses keep their original currency. The recap reports in the
// gathering's most used currency, taking the display snapshot (display_amount /
// display_currency) captured at save time when it matches, and only falling
// back to a live USD conversion for rows that have none. Refund entries are
// negative rows, so they lower the totals without any special case.

import { fetchUsdRates, convertViaUsd } from './currencyRates.ts';

const TRAVELER_ROLES = ['owner', 'admin', 'member'];

// Per-item participants: the opt-in attendee list, or (except for flights) the
// creator when nobody has joined yet. Mirrors src/lib/gatheringHelpers.js so the
// recap counts the same people the app shows.
export function itemParticipantIds(item) {
  if (!item) return [];
  const attendees = item.attendee_user_ids || [];
  if (item.type === 'flight') return attendees;
  return attendees.length ? attendees : (item.owner_id ? [item.owner_id] : []);
}

export function formatMoney(amount, currency, opts = {}) {
  const value = Number(amount || 0);
  const code = String(currency || 'USD').toUpperCase();
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      currencyDisplay: opts.code ? 'code' : 'symbol',
      maximumFractionDigits: Math.abs(value) >= 1000 ? 0 : 2,
    }).format(value);
  } catch {
    return `${code} ${value.toFixed(0)}`;
  }
}

export function formatDayLabel(iso) {
  const d = new Date(`${iso}T12:00:00Z`);
  if (isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC',
  }).format(d);
}

function isoDay(value) {
  const raw = String(value || '');
  return raw.length >= 10 ? raw.slice(0, 10) : '';
}

function rangeLabel(startIso, endIso) {
  if (!startIso) return '';
  const s = new Date(`${startIso}T12:00:00Z`);
  if (isNaN(s.getTime())) return '';
  const short = (d, withYear) => new Intl.DateTimeFormat('en-US', {
    month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC',
  }).format(d);
  if (!endIso || endIso === startIso) return short(s, true);
  const e = new Date(`${endIso}T12:00:00Z`);
  if (isNaN(e.getTime())) return short(s, true);
  const sameYear = s.getUTCFullYear() === e.getUTCFullYear();
  return `${short(s, !sameYear)} - ${short(e, true)}`;
}

function placeLabel(place, fallback) {
  if (!place) return String(fallback || '').trim();
  return String(place.city || place.name || place.address || fallback || '').trim();
}

function coordsOf(place) {
  if (!place || typeof place.lat !== 'number' || typeof place.lng !== 'number') return null;
  return { lat: place.lat, lng: place.lng };
}

function mostUsedCurrency(expenses) {
  const tally = new Map();
  for (const e of expenses) {
    const c = String(e.currency || 'USD').toUpperCase();
    tally.set(c, (tally.get(c) || 0) + 1);
  }
  let best = 'USD';
  let top = 0;
  for (const [c, n] of tally) {
    if (n > top) { top = n; best = c; }
  }
  return best;
}

export function buildTripRecap({ gathering, members, items, expenses, splits, rates }) {
  const reportCurrency = mostUsedCurrency(expenses);
  const rateTable = rates || {};

  const inReport = (amount, currency) => {
    const value = Number(amount || 0);
    if (!value) return 0;
    const from = String(currency || 'USD').toUpperCase();
    if (from === reportCurrency) return value;
    const converted = convertViaUsd(value, from, reportCurrency, rateTable);
    return converted == null ? value : converted;
  };

  // The amount an expense contributes to the report currency: the snapshot
  // taken at save time when it was taken in this same currency, else live.
  const expenseInReport = (expense) => {
    if (!expense) return 0;
    if (expense.display_amount != null && String(expense.display_currency || '').toUpperCase() === reportCurrency) {
      return Number(expense.display_amount) || 0;
    }
    return inReport(expense.amount, expense.currency);
  };

  const expenseById = new Map(expenses.map((e) => [e.id, e]));

  const travelers = (members || []).filter(
    (m) => TRAVELER_ROLES.includes(m.role) && (m.user_id || m.email),
  );

  // ── Days ──────────────────────────────────────────────────────────────────
  const sortedItems = [...items].sort(
    (a, b) => new Date(a.start_datetime || 0) - new Date(b.start_datetime || 0),
  );
  const dayBuckets = new Map();
  for (const item of sortedItems) {
    const day = isoDay(item.start_datetime);
    if (!day) continue;
    if (!dayBuckets.has(day)) dayBuckets.set(day, []);
    dayBuckets.get(day).push(item);
  }
  const days = [...dayBuckets.keys()].sort().map((date) => ({
    date,
    label: formatDayLabel(date),
    items: dayBuckets.get(date).map((item) => ({
      time: String(item.start_datetime || '').slice(11, 16),
      title: item.title || '',
      type: item.type || 'other',
      place: placeLabel(item.to_place || item.place, item.location_to || item.location_name),
    })),
  }));

  // ── Places (ordered, with coordinates, for the map sketch) ────────────────
  const placeMap = new Map();
  for (const item of sortedItems) {
    for (const place of [item.from_place, item.to_place, item.place]) {
      const coords = coordsOf(place);
      if (!coords) continue;
      const key = `${coords.lat.toFixed(3)},${coords.lng.toFixed(3)}`;
      if (placeMap.has(key)) continue;
      placeMap.set(key, {
        name: placeLabel(place, ''),
        full_name: place.name || '',
        country: place.country || '',
        city: place.city || '',
        lat: coords.lat,
        lng: coords.lng,
      });
    }
  }
  const places = [...placeMap.values()];
  const cities = [...new Set(places.map((p) => p.city || p.name).filter(Boolean))];
  const countries = [...new Set(places.map((p) => p.country).filter(Boolean))];

  const startIso = days.length ? days[0].date : isoDay(gathering?.start_date);
  const endIso = days.length ? days[days.length - 1].date : isoDay(gathering?.end_date);
  const dayCount = startIso && endIso
    ? Math.max(1, Math.round((new Date(`${endIso}T12:00:00Z`) - new Date(`${startIso}T12:00:00Z`)) / 86400000) + 1)
    : days.length;

  // ── Money ─────────────────────────────────────────────────────────────────
  const groupTotal = expenses.reduce((sum, e) => sum + expenseInReport(e), 0);

  const categoryTally = new Map();
  for (const e of expenses) {
    const key = e.category || 'other';
    categoryTally.set(key, (categoryTally.get(key) || 0) + expenseInReport(e));
  }
  const byCategory = [...categoryTally.entries()]
    .map(([key, amount]) => ({ key, amount }))
    .filter((c) => Math.abs(c.amount) > 0.004)
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));

  const splitsByMember = new Map();
  for (const split of splits) {
    const expense = expenseById.get(split.expense_id);
    if (!expense) continue;
    const ratio = expense.amount ? expenseInReport(expense) / Number(expense.amount) : 0;
    const value = Number(split.amount || 0) * ratio;
    splitsByMember.set(split.member_id, (splitsByMember.get(split.member_id) || 0) + value);
  }

  // ── Per member ────────────────────────────────────────────────────────────
  const perMember = travelers.map((member) => {
    const mine = sortedItems.filter((item) => itemParticipantIds(item).includes(member.user_id));
    const route = [];
    for (const item of mine) {
      const from = placeLabel(item.from_place, item.location_from);
      const to = placeLabel(item.to_place || item.place, item.location_to || item.location_name);
      if (from && route.length === 0) route.push(from);
      if (to && route[route.length - 1] !== to) route.push(to);
    }
    const myPlaces = new Set();
    for (const item of mine) {
      const label = placeLabel(item.to_place || item.place, item.location_to || item.location_name);
      if (label) myPlaces.add(label);
    }
    const paid = expenses
      .filter((e) => e.payer_member_id === member.id)
      .reduce((sum, e) => sum + expenseInReport(e), 0);
    const share = splitsByMember.get(member.id) || 0;
    return {
      member_id: member.id,
      user_id: member.user_id || '',
      email: member.email || '',
      name: member.full_name || member.email || 'Traveler',
      role: member.role,
      route,
      stops: mine.length,
      places: [...myPlaces],
      paid,
      share,
      first_day: mine.length ? isoDay(mine[0].start_datetime) : '',
      last_day: mine.length ? isoDay(mine[mine.length - 1].start_datetime) : '',
    };
  });

  const destinationLine = (countries.length ? countries.join(' · ') : '')
    || (gathering?.destination_places || []).map((p) => p.name).filter(Boolean).join(' · ')
    || (gathering?.destinations || []).join(' · ')
    || '';

  return {
    gathering: {
      id: gathering?.id || '',
      name: gathering?.name || 'The trip',
      cover_image: gathering?.cover_image || '',
      whatsapp_url: gathering?.whatsapp_url || '',
      closed_at: gathering?.closed_at || '',
    },
    dates: { start: startIso, end: endIso, label: rangeLabel(startIso, endIso), days: dayCount },
    destination_line: destinationLine,
    places,
    cities,
    countries,
    days,
    totals: { currency: reportCurrency, group_total: groupTotal, by_category: byCategory },
    counts: {
      items: sortedItems.length,
      places: places.length,
      cities: cities.length,
      countries: countries.length,
      days: dayCount,
      travelers: travelers.length,
    },
    members: perMember,
  };
}

export async function loadTripRecap(base44, gatheringId, ratesAppId) {
  const [gathering, members, rawItems, rawExpenses, rawSplits] = await Promise.all([
    base44.asServiceRole.entities.Gathering.get(gatheringId),
    base44.asServiceRole.entities.Member.filter({ gathering_id: gatheringId }),
    base44.asServiceRole.entities.JourneyItem.filter({ gathering_id: gatheringId }),
    base44.asServiceRole.entities.Expense.filter({ gathering_id: gatheringId }),
    base44.asServiceRole.entities.ExpenseSplit.filter({ gathering_id: gatheringId }),
  ]);

  const items = (rawItems || []).filter((i) => i.is_deleted !== true);
  const expenses = (rawExpenses || []).filter((e) => e.is_deleted !== true);
  const expenseIds = new Set(expenses.map((e) => e.id));
  const splits = (rawSplits || []).filter((s) => expenseIds.has(s.expense_id));

  let rates = {};
  if (ratesAppId) {
    try {
      rates = await fetchUsdRates(ratesAppId);
    } catch {
      // Without rates the recap still works: rows keep their own currency value.
      rates = {};
    }
  }

  return buildTripRecap({ gathering, members, items, expenses, splits, rates });
}