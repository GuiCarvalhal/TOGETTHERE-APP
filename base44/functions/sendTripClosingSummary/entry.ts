// Closing summary for a finished trip.
//
// The gathering owner closes the trip; this builds the group recap once, renders
// the group PDF, stores it on the gathering (public URL, so it can be opened from
// an e-mail or dropped in the group chat) and sends every member their own
// version: their route and their money first, the group's experience below.
//
// Called with { gathering_id, send } — `send: false` only rebuilds the PDF.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { secrets } from 'base44:runtime';
import { getMyMember } from '../../shared/gatheringAcl.ts';
import { loadTripRecap, formatMoney } from '../../shared/tripRecap.ts';
import { renderTripRecapPdf } from '../../shared/tripRecapPdf.ts';

const APP_URL = 'https://togethere.app';
const CATEGORY_LABELS = {
  food: 'food',
  lodging: 'lodging',
  transport: 'transport',
  activities: 'activities',
  other: 'other costs',
};

function firstName(name) {
  return String(name || '').trim().split(/\s+/)[0] || 'there';
}

function buildVariables(recap, member, pdfUrl, tripUrl) {
  const currency = recap.totals.currency;
  const money = (value) => formatMoney(value, currency);
  const route = member.route.length ? member.route.join('  ·  ') : (recap.destination_line || 'The whole group route');
  const stops = member.stops
    ? `${member.stops} ${member.stops === 1 ? 'stop' : 'stops'} of your own${member.places.length ? `, across ${member.places.length} ${member.places.length === 1 ? 'place' : 'places'}` : ''}`
    : 'Nothing was logged under your name on this trip, so here is the group route.';

  const top = recap.totals.by_category[0];
  const topLine = top
    ? ` The biggest shared cost was ${CATEGORY_LABELS[top.key] || top.key} (${money(top.amount)}).`
    : '';
  const groupLine = `${recap.counts.days} ${recap.counts.days === 1 ? 'day' : 'days'}, ${recap.counts.places} places across ${recap.counts.cities} ${recap.counts.cities === 1 ? 'city' : 'cities'}.${topLine}`;

  return {
    first_name: firstName(member.name),
    gathering_name: recap.gathering.name,
    trip_dates: recap.dates.label || 'Dates not set',
    destination_line: recap.destination_line || 'A trip worth remembering',
    personal_route: route,
    personal_stops: stops,
    personal_spent: money(member.share),
    personal_paid: money(member.paid),
    group_people: String(recap.counts.travelers),
    group_places: String(recap.counts.places),
    group_total: money(recap.totals.group_total),
    group_line: groupLine,
    pdf_url: pdfUrl,
    trip_url: tripUrl,
  };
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
    if (!me || me.role !== 'owner') {
      return Response.json({ error: 'Only the gathering owner can close the trip' }, { status: 403 });
    }

    let ratesAppId = '';
    try {
      ratesAppId = secrets.get('OPENEXCHANGERATES_APP_ID') || '';
    } catch {
      ratesAppId = '';
    }

    const recap = await loadTripRecap(base44, gatheringId, ratesAppId);

    const bytes = await renderTripRecapPdf(recap);
    const file = new File([bytes], `trip-recap-${gatheringId}.pdf`, { type: 'application/pdf' });
    const uploaded = await base44.asServiceRole.integrations.Core.UploadPublicFile({ file });
    const pdfUrl = uploaded?.file_url || '';

    // E-mail links must open the live app, never a builder preview origin.
    const headerOrigin = (req.headers.get('X-Base44-App-Url') || '').replace(/\/$/, '');
    const origin = headerOrigin.endsWith('togethere.app') ? headerOrigin : APP_URL;
    const tripUrl = `${origin}/gathering/${gatheringId}/journey`;

    await base44.asServiceRole.entities.Gathering.update(gatheringId, {
      closing_summary_pdf_url: pdfUrl,
      closing_summary_sent_at: new Date().toISOString(),
    });

    if (!send) {
      // Rebuild only: also returns one member's variables so the e-mail can be
      // inspected without delivering it to anyone.
      const sample = recap.members.find((m) => m.email);
      return Response.json({
        pdf_url: pdfUrl,
        sent: 0,
        failed: [],
        recipients: 0,
        counts: recap.counts,
        sample: sample ? buildVariables(recap, sample, pdfUrl, tripUrl) : null,
      });
    }

    const recipients = recap.members.filter((m) => m.email);
    const failed = [];
    let sent = 0;

    // Batches of 5 keep the worker well inside its connection budget.
    for (let i = 0; i < recipients.length; i += 5) {
      const chunk = recipients.slice(i, i + 5);
      const results = await Promise.allSettled(
        chunk.map((member) =>
          base44.asServiceRole.integrations.Core.SendEmail({
            to: member.email,
            template_name: 'TripClosingSummary',
            category: 'transactional',
            variables: buildVariables(recap, member, pdfUrl, tripUrl),
          }),
        ),
      );
      results.forEach((result, index) => {
        const member = chunk[index];
        if (result.status === 'rejected') {
          failed.push({ email: member.email, reason: result.reason?.message || 'send_failed' });
          return;
        }
        if (result.value && result.value.success === false) {
          failed.push({ email: member.email, reason: result.value.reason || 'blocked' });
          return;
        }
        sent += 1;
      });
    }

    return Response.json({
      pdf_url: pdfUrl,
      recipients: recipients.length,
      sent,
      failed,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}