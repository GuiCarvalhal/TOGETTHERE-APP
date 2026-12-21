// Closing a trip produces three separate things, and each one only reaches the
// people it belongs to:
//
//  1. The trip album PDF — journey memories only, no money at all. It is stored
//     on the gathering with a public URL so it can be opened from the e-mail or
//     dropped in the group chat.
//  2. A keepsake e-mail to every traveler: their own route first, then the group.
//  3. A closing statement to the PAYERS only — whoever paid for at least one
//     expense. People who never paid (often children in a family unit) are left
//     out, because the money is not theirs to receive.
//
// Called with { gathering_id, send } — `send: false` only rebuilds the PDF and
// returns the variables of both e-mails for inspection.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { secrets } from 'base44:runtime';
import { getMyMember } from '../../shared/gatheringAcl.ts';
import { loadTripRecap, formatMoney, formatDayLabel } from '../../shared/tripRecap.ts';
import { renderTripMemoryPdf } from '../../shared/tripMemoryPdf.ts';
import { computeAchievementStatsBatch } from '../../shared/achievementStats.ts';
import { badgeSummary } from '../../shared/tripBadges.ts';

const APP_URL = 'https://togethere.app';
const LOGO_URL = 'https://media.base44.com/images/public/6aaf0809fb7946eb822b16b4/4cdfdd6da_logo.png';

// The expense form has exactly these five categories, so the statement's chart
// can be laid out as fixed bars instead of a dynamic list.
const CATEGORIES = [
  { key: 'food', label: 'Food & drink' },
  { key: 'lodging', label: 'Lodging' },
  { key: 'transport', label: 'Transport' },
  { key: 'activities', label: 'Activities' },
  { key: 'other', label: 'Other' },
];

function firstName(name) {
  return String(name || '').trim().split(/\s+/)[0] || 'there';
}

function dedupeByEmail(list) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const key = String(item.email || '').trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

// ── E-mail 1: the memories ──────────────────────────────────────────────────
function journeyVariables(recap, member, badges, pdfUrl, tripUrl) {
  const hasOwn = member.stops > 0;
  const groupRoute = recap.cities.slice(0, 8).join('  ·  ') || recap.destination_line;
  const route = hasOwn && member.route.length ? member.route.join('  ·  ') : groupRoute;
  const stops = hasOwn
    ? `${member.stops} ${member.stops === 1 ? 'stop' : 'stops'} of your own${
        member.places.length
          ? `, across ${member.places.length} ${member.places.length === 1 ? 'place' : 'places'}`
          : ''
      }`
    : 'You did not log segments of your own on this one, so here is the route the group covered.';
  const days = hasOwn && member.first_day
    ? `${formatDayLabel(member.first_day)}${member.last_day && member.last_day !== member.first_day ? ` to ${formatDayLabel(member.last_day)}` : ''}`
    : 'The whole trip, start to finish.';

  const explorers = recap.members
    .filter((m) => m.stops > 0)
    .sort((a, b) => b.stops - a.stops)
    .slice(0, 8)
    .map((m) => `${firstName(m.name)} covered ${m.places.length} ${m.places.length === 1 ? 'place' : 'places'}`);

  const collectors = recap.members
    .map((m) => ({ name: firstName(m.name), badges: m.user_id ? badges.get(m.user_id) : null }))
    .filter((entry) => entry.badges && entry.badges.count > 0)
    .sort((a, b) => b.badges.count - a.badges.count);

  const badgeLine = collectors.length
    ? `${collectors
        .slice(0, 6)
        .map((c) => `${c.name} ${c.badges.count} ${c.badges.count === 1 ? 'badge' : 'badges'}`)
        .join(' · ')}. ${collectors[0].name} leads the group with ${collectors[0].badges.count}.`
    : 'No badges unlocked in the group yet.';

  return {
    first_name: firstName(member.name),
    gathering_name: recap.gathering.name,
    trip_dates: recap.dates.label || 'Dates not set',
    destination_line: recap.destination_line || 'A trip worth remembering',
    hero_image: recap.gathering.cover_image || recap.place_photos?.[0]?.url || LOGO_URL,
    personal_kicker: hasOwn ? 'Your part of it' : 'The route you shared',
    personal_route: route || recap.destination_line || 'The group route',
    personal_stops: stops,
    personal_days: days,
    group_people: String(recap.counts.travelers),
    group_places: String(recap.counts.places),
    group_days: String(recap.counts.days),
    group_countries: String(recap.counts.countries),
    group_line: `${recap.counts.days} ${recap.counts.days === 1 ? 'day' : 'days'}, ${
      recap.counts.places
    } ${recap.counts.places === 1 ? 'place' : 'places'} across ${recap.counts.cities} ${
      recap.counts.cities === 1 ? 'city' : 'cities'
    }${recap.countries.length ? ` (${recap.countries.join(' · ')})` : ''}.`,
    group_explorers: explorers.length
      ? `${explorers.join(' · ')}.`
      : 'Nobody logged segments of their own this time, so the whole group shared one route.',
    group_badges: badgeLine,
    places_line:
      recap.places
        .map((p) => p.full_name || p.name)
        .filter(Boolean)
        .slice(0, 30)
        .join(' · ') || 'No places were mapped on this trip.',
    pdf_url: pdfUrl,
    trip_url: tripUrl,
  };
}

// ── E-mail 2: the closing statement ─────────────────────────────────────────
function payerItems(payer, money) {
  const shown = payer.items.slice(0, 4).map((item) => `${item.title || 'Expense'} ${money(item.amount)}`);
  const extra = payer.items.length - shown.length;
  const count = `${payer.items.length} ${payer.items.length === 1 ? 'expense' : 'expenses'}`;
  return `${count}: ${shown.join(' · ')}${extra > 0 ? ` and ${extra} more` : ''}.`;
}

function statementVariables(recap, member, gathering, origin) {
  const currency = recap.totals.currency;
  const money = (value) => formatMoney(value, currency);
  const byCategory = new Map(recap.totals.by_category.map((c) => [c.key, c]));

  const variables = {
    first_name: firstName(member.name),
    gathering_name: recap.gathering.name,
    trip_dates: recap.dates.label || 'Dates not set',
    destination_line: recap.destination_line || 'A trip worth remembering',
    currency,
    group_total: money(recap.totals.group_total),
    expense_count: `${recap.totals.expense_count} ${
      recap.totals.expense_count === 1 ? 'shared expense' : 'shared expenses'
    }`,
    settings_url: `${origin}/gathering/${gathering.id}/settings`,
  };

  CATEGORIES.forEach((category, index) => {
    const row = byCategory.get(category.key);
    variables[`cat${index + 1}_label`] = category.label;
    variables[`cat${index + 1}_amount`] = row ? money(row.amount) : '—';
    // A visible stub for anything non-zero keeps a tiny category readable.
    variables[`cat${index + 1}_pct`] = row ? String(Math.min(100, Math.max(2, row.pct))) : '0';
  });

  const payers = recap.payers;
  const payerSlots = payers.slice(0, 6);
  for (let index = 0; index < 6; index += 1) {
    const payer = payerSlots[index];
    variables[`p${index + 1}_name`] = payer ? `${payer.name} · ${money(payer.paid)}` : '';
    variables[`p${index + 1}_items`] = payer ? payerItems(payer, money) : '';
  }
  if (payers.length > 6) {
    variables.p6_name = `+${payers.length - 5} more payers`;
    variables.p6_items = `${payers
      .slice(5)
      .map((payer) => `${payer.name} (${money(payer.paid)})`)
      .join(' · ')}.`;
  }

  const settlement = recap.settlement;
  const shown = settlement.length > 6 ? settlement.slice(0, 5) : settlement.slice(0, 6);
  for (let index = 0; index < 6; index += 1) {
    const transfer = shown[index];
    variables[`s${index + 1}_line`] = transfer
      ? `${transfer.from} → ${transfer.to} · ${money(transfer.amount)}`
      : '';
  }
  if (!settlement.length) {
    variables.s1_line = 'Nothing outstanding: everyone is even.';
  } else if (settlement.length > 6) {
    variables.s6_line = `…and ${settlement.length - 5} more transfers, all listed in the app.`;
  }

  variables.settled_note =
    recap.totals.settled_count > 0
      ? `${recap.totals.settled_count} ${
          recap.totals.settled_count === 1 ? 'expense was' : 'expenses were'
        } already marked as settled, so ${
          recap.totals.settled_count === 1 ? 'it is' : 'they are'
        } part of the totals but not of who-pays-whom.`
      : '';

  variables.finalize_note = gathering.settled_at
    ? `Payments were finalized on ${new Date(gathering.settled_at).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })}. If something still needs adjusting, the owner can reopen the balance at any time.`
    : 'Once everyone has paid what the statement shows, the trip owner (or an admin) can mark the balance as settled in the gathering settings. From then on the trip stops counting toward anyone’s open balances on Home.';

  return variables;
}

// The opening page of the album: the agent reads the group's profiles and the
// shape of the route, and writes what the trip felt like. Only flavour from the
// profiles — it is never allowed to invent an event, and money never enters the
// keepsake.
function spiritPrompt(recap) {
  const people = (recap.members || [])
    .map((member) => {
      const bits = [
        member.name,
        member.home_city ? `based in ${member.home_city}` : '',
        member.interests.length ? `loves ${member.interests.slice(0, 4).join(', ')}` : '',
        member.dietary.length ? `eats ${member.dietary.slice(0, 3).join(', ')}` : '',
        member.budget ? `${member.budget} traveller` : '',
        `${member.stops} segments logged, ${member.places.length} places`,
      ].filter(Boolean);
      return `- ${bits.join(' · ')}`;
    })
    .join('\n');

  return `You are writing the opening page of a printed keepsake album for a group trip.

Facts about the trip:
- Name: ${recap.gathering.name}
- Dates: ${recap.dates.label || 'not set'} (${recap.counts.days} days)
- Travelers: ${recap.counts.travelers}
- Places: ${recap.counts.places}${recap.cities.length ? ` across ${recap.cities.slice(0, 12).join(', ')}` : ''}
- Countries: ${recap.countries.join(', ') || 'not recorded'}

The travelers and what they are like:
${people || '- no profiles recorded'}

Write, in English:
1. "title": a short evocative title for the spirit of this trip, at most 6 words, no quotation marks.
2. "paragraphs": two or three short paragraphs (35-60 words each) about the character of this group and this route: how they travelled, what they were after, the rhythm of the days. Use the interests above only as flavour, never as a claim that something happened.
3. "highlights": three very short phrases (max 8 words each) that read like captions of the trip's character.

Rules: never invent places, events, meals, weather, people or quotes. Never mention money, prices, budgets, balances or receipts. No emoji, no markdown, no headings, no first person.`;
}

async function sendBatch(base44, recipients, build, templateName) {
  let sent = 0;
  const failed = [];
  // Batches of 5 keep the worker well inside its connection budget.
  for (let index = 0; index < recipients.length; index += 5) {
    const chunk = recipients.slice(index, index + 5);
    const results = await Promise.allSettled(
      chunk.map((recipient) =>
        base44.asServiceRole.integrations.Core.SendEmail({
          to: recipient.email,
          template_name: templateName,
          category: 'transactional',
          variables: build(recipient),
        }),
      ),
    );
    results.forEach((result, position) => {
      const recipient = chunk[position];
      if (result.status === 'rejected') {
        failed.push({ email: recipient.email, reason: result.reason?.message || 'send_failed' });
        return;
      }
      if (result.value && result.value.success === false) {
        failed.push({ email: recipient.email, reason: result.value.reason || 'blocked' });
        return;
      }
      sent += 1;
    });
  }
  return { recipients: recipients.length, sent, failed };
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const gatheringId = body.gathering_id;
    const send = body.send !== false;
    if (!gatheringId) return Response.json({ error: 'gathering_id is required' }, { status: 400 });

    const me = await getMyMember(base44, gatheringId, user.id);
    if (!me || (me.role !== 'owner' && me.role !== 'admin')) {
      return Response.json({ error: 'Only the gathering owner or an admin can close the trip' }, { status: 403 });
    }

    let ratesAppId = '';
    try {
      ratesAppId = secrets.get('OPENEXCHANGERATES_APP_ID') || '';
    } catch {
      ratesAppId = '';
    }

    const recap = await loadTripRecap(base44, gatheringId, ratesAppId);

    // Lifetime badges, so the group section can name what people collected
    // beyond this trip. A failure here must never block the closing.
    const badgesByUser = new Map();
    try {
      const travelerIds = [...new Set(recap.members.map((m) => m.user_id).filter(Boolean))].slice(0, 30);
      // Read one by one: a single unreadable id must not cost the whole group
      // its badges.
      const lookups = await Promise.allSettled(
        travelerIds.map((id) => base44.asServiceRole.entities.User.get(id)),
      );
      const users = lookups
        .filter((result) => result.status === 'fulfilled' && result.value?.id)
        .map((result) => result.value);
      if (users.length) {
        const stats = await computeAchievementStatsBatch(base44.asServiceRole.entities, users);
        for (const account of users) {
          badgesByUser.set(account.id, badgeSummary(stats.get(account.id) || {}));
        }
      }
    } catch {
      // Badges are decoration: the closing still goes out without them.
    }

    // The spirit page. A failure here costs the album one page, never the trip.
    let spirit = null;
    try {
      const written = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt: spiritPrompt(recap),
        response_json_schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            paragraphs: { type: 'array', items: { type: 'string' } },
            highlights: { type: 'array', items: { type: 'string' } },
          },
          required: ['title', 'paragraphs'],
        },
      });
      if (written && written.title && Array.isArray(written.paragraphs) && written.paragraphs.length) {
        spirit = written;
      }
    } catch {
      spirit = null;
    }

    const bytes = await renderTripMemoryPdf(recap, badgesByUser, { spirit });
    const file = new File([bytes], `trip-memories-${gatheringId}.pdf`, { type: 'application/pdf' });
    const uploaded = await base44.asServiceRole.integrations.Core.UploadPublicFile({ file });
    const pdfUrl = uploaded?.file_url || '';

    // E-mail links must open the live app, never a builder preview origin.
    const headerOrigin = (req.headers.get('X-Base44-App-Url') || '').replace(/\/$/, '');
    const origin = headerOrigin.endsWith('togethere.app') ? headerOrigin : APP_URL;
    const tripUrl = `${origin}/gathering/${gatheringId}/journey`;
    // The album is shared as a page on the app's own domain, never as the raw
    // storage URL: it opens with the brand around it and offers the download.
    const albumUrl = `${origin}/memories/${gatheringId}`;

    await base44.asServiceRole.entities.Gathering.update(gatheringId, {
      closing_summary_pdf_url: pdfUrl,
      closing_summary_sent_at: new Date().toISOString(),
    });

    const gathering = recap.gathering;
    const travelers = dedupeByEmail(recap.members.filter((m) => m.email));
    const payers = dedupeByEmail(recap.payers);

    if (!send) {
      // Rebuild only: return both sets of variables so the e-mails can be
      // inspected without delivering anything.
      return Response.json({
        pdf_url: pdfUrl,
        album_url: albumUrl,
        counts: recap.counts,
        spirit,
        sample: {
          journey: travelers[0]
            ? journeyVariables(recap, travelers[0], badgesByUser, albumUrl, tripUrl)
            : null,
          statement: payers[0] ? statementVariables(recap, payers[0], gathering, origin) : null,
        },
      });
    }

    const journey = await sendBatch(
      base44,
      travelers,
      (member) => journeyVariables(recap, member, badgesByUser, albumUrl, tripUrl),
      'TripJourneySummary',
    );

    // The statement is only for people who actually put money in. With nobody
    // to pay it, there is nothing to send.
    const statement = payers.length
      ? await sendBatch(
          base44,
          payers,
          (member) => statementVariables(recap, member, gathering, origin),
          'TripFinancialStatement',
        )
      : { recipients: 0, sent: 0, failed: [] };

    return Response.json({ pdf_url: pdfUrl, album_url: albumUrl, journey, statement });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}