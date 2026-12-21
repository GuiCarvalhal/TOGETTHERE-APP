// The trip memories PDF: the public keepsake of a finished trip.
//
// Journey only. It carries no money of any kind — the numbers belong to the
// private financial statement e-mail, never to a document anyone can open from
// a link. Layout: cover, the region you covered, postcards of the places the app
// already has photos for, who was there, and the trip day by day.

import { jsPDF } from 'npm:jspdf@4.0.0';

const TERRA = [224, 92, 72];
const INK = [18, 29, 43];
const MUTED = [85, 95, 109];
const CREAM = [248, 246, 241];
const BORDER = [217, 212, 201];
const WHITE = [255, 255, 255];

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 20;
const CONTENT_W = PAGE_W - MARGIN * 2;

const ROLE_LABELS = { owner: 'Organizer', admin: 'Admin', member: 'Member', viewer: 'Viewer' };

function paint(doc) {
  doc.setFillColor(...CREAM);
  doc.rect(0, 0, PAGE_W, PAGE_H, 'F');
}

function text(doc, value, x, y, opts = {}) {
  doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
  doc.setFontSize(opts.size || 10);
  doc.setTextColor(...(opts.color || INK));
  doc.text(String(value || ''), x, y, opts.align ? { align: opts.align } : undefined);
}

function wrap(doc, value, width, size) {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(size);
  return doc.splitTextToSize(String(value || ''), width);
}

function kicker(doc, value, x, y, color) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...(color || MUTED));
  doc.text(String(value || '').toUpperCase(), x, y);
}

function rule(doc, y) {
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.line(MARGIN, y, PAGE_W - MARGIN, y);
}

function initialsOf(name) {
  return String(name || '?')
    .split(/\s+/)
    .map((part) => part[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

// Pixel size of the bytes we just fetched, so a photo is fitted instead of
// stretched into its frame.
function imageSize(bytes, format) {
  try {
    if (format === 'PNG' && bytes.length > 24) {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      return { w: view.getUint32(16), h: view.getUint32(20) };
    }
    if (format === 'JPEG') {
      let i = 2;
      while (i < bytes.length - 9) {
        if (bytes[i] !== 0xff) { i += 1; continue; }
        const marker = bytes[i + 1];
        if (marker >= 0xc0 && marker <= 0xc3) {
          return { h: (bytes[i + 5] << 8) | bytes[i + 6], w: (bytes[i + 7] << 8) | bytes[i + 8] };
        }
        const len = (bytes[i + 2] << 8) | bytes[i + 3];
        if (len <= 0) break;
        i += 2 + len;
      }
    }
  } catch {
    // Unreadable header: fall back to a square frame.
  }
  return null;
}

async function fetchImage(url) {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (!bytes.length || bytes.length > 6000000) return null;
    // Trust the bytes, not the content-type: jsPDF only takes JPEG and PNG, and
    // a provider that answers with WebP would otherwise leave an empty frame.
    const isPng = bytes[0] === 0x89 && bytes[1] === 0x50;
    const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
    if (!isPng && !isJpeg) return null;
    const format = isPng ? 'PNG' : 'JPEG';
    const contentType = isPng ? 'image/png' : 'image/jpeg';
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
    const size = imageSize(bytes, format);
    return { dataUrl: `data:${contentType};base64,${btoa(binary)}`, format, size };
  } catch {
    return null;
  }
}

// Fit a photo inside a frame, centred, never cropped or stretched.
function drawPhoto(doc, image, boxX, boxY, boxW, boxH) {
  if (!image) return false;
  const ratio = image.size && image.size.h ? image.size.w / image.size.h : boxW / boxH;
  let w = boxW;
  let h = w / ratio;
  if (h > boxH) {
    h = boxH;
    w = h * ratio;
  }
  try {
    doc.addImage(image.dataUrl, image.format, boxX + (boxW - w) / 2, boxY + (boxH - h) / 2, w, h);
    return true;
  } catch {
    return false;
  }
}

function coverPage(doc, recap, hero) {
  doc.setFillColor(...TERRA);
  doc.rect(0, 0, PAGE_W, 74, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(0, 0, 0);
  doc.text('TOGETTHERE', MARGIN, 20);
  doc.setFontSize(7);
  doc.text('TRIP MEMORIES', MARGIN, 26);

  const titleLines = wrap(doc, recap.gathering.name, CONTENT_W, 26);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.setTextColor(0, 0, 0);
  doc.text(titleLines.slice(0, 3), MARGIN, 46);

  let y = 86;
  const sub = [recap.dates.label, recap.destination_line].filter(Boolean).join('  ·  ');
  if (sub) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(...MUTED);
    doc.text(wrap(doc, sub, CONTENT_W, 11), MARGIN, y);
    y += 12;
  }

  if (hero) {
    const boxH = 96;
    doc.setFillColor(...WHITE);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.3);
    doc.rect(MARGIN, y, CONTENT_W, boxH, 'FD');
    drawPhoto(doc, hero, MARGIN + 2, y + 2, CONTENT_W - 4, boxH - 4);
    y += boxH + 14;
  }

  rule(doc, y);
  y += 12;
  const stats = [
    { label: 'Travelers', value: String(recap.counts.travelers) },
    { label: 'Places', value: String(recap.counts.places) },
    { label: 'Days', value: String(recap.counts.days) },
    { label: 'Countries', value: String(recap.counts.countries) },
  ];
  const colW = CONTENT_W / stats.length;
  stats.forEach((stat, i) => {
    const x = MARGIN + colW * i;
    kicker(doc, stat.label, x, y);
    text(doc, stat.value, x, y + 9, { bold: true, size: 16 });
  });

  y += 26;
  if (recap.cities.length) {
    kicker(doc, 'Where you went', MARGIN, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...INK);
    doc.text(wrap(doc, recap.cities.slice(0, 14).join(' · '), CONTENT_W, 10), MARGIN, y + 8);
  }
}

function mapPage(doc, recap) {
  doc.addPage();
  paint(doc);
  kicker(doc, 'The region you covered', MARGIN, 26);
  text(doc, 'Every place the group passed through, in travel order.', MARGIN, 35, { size: 10, color: MUTED });

  const places = recap.places || [];
  const boxX = MARGIN;
  const boxY = 44;
  const boxW = CONTENT_W;
  const boxH = 122;

  doc.setFillColor(...WHITE);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.rect(boxX, boxY, boxW, boxH, 'FD');

  if (!places.length) {
    text(doc, 'No mapped places on this trip.', boxX + 8, boxY + boxH / 2, { size: 10, color: MUTED });
    return;
  }

  // A light dot grid so the sketch reads as a map rather than a diagram.
  doc.setFillColor(...BORDER);
  for (let gx = boxX + 8; gx < boxX + boxW - 4; gx += 8) {
    for (let gy = boxY + 8; gy < boxY + boxH - 4; gy += 8) {
      doc.circle(gx, gy, 0.12, 'F');
    }
  }

  const lats = places.map((p) => p.lat);
  const lngs = places.map((p) => p.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const spanLat = Math.max(maxLat - minLat, 0.4);
  const spanLng = Math.max(maxLng - minLng, 0.4);
  const pad = 18;
  const project = (place) => ({
    x: boxX + pad + ((place.lng - minLng) / spanLng) * (boxW - pad * 2),
    y: boxY + boxH - pad - ((place.lat - minLat) / spanLat) * (boxH - pad * 2),
  });

  doc.setDrawColor(...TERRA);
  doc.setLineWidth(0.6);
  for (let i = 1; i < places.length; i += 1) {
    const a = project(places[i - 1]);
    const b = project(places[i]);
    doc.line(a.x, a.y, b.x, b.y);
  }

  places.forEach((place, i) => {
    const point = project(place);
    doc.setFillColor(...TERRA);
    doc.circle(point.x, point.y, 3.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6);
    doc.setTextColor(...WHITE);
    doc.text(String(i + 1), point.x, point.y + 1, { align: 'center' });
  });

  let y = boxY + boxH + 12;
  kicker(doc, 'Places visited', MARGIN, y);
  y += 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  places.slice(0, 40).forEach((place, i) => {
    if (y > PAGE_H - 24) return;
    const name = String(place.full_name || place.name || '').slice(0, 62);
    const country = place.country ? `  ·  ${place.country}` : '';
    doc.setTextColor(...INK);
    doc.text(`${i + 1}. ${name}${country}`, MARGIN, y);
    y += 5.2;
  });
}

function postcardsPage(doc, recap, photos) {
  if (!photos.length) return;
  doc.addPage();
  paint(doc);
  kicker(doc, 'Postcards', MARGIN, 26);
  text(doc, 'The places you saved along the way.', MARGIN, 35, { size: 10, color: MUTED });

  const gap = 6;
  const cardW = (CONTENT_W - gap) / 2;
  const cardH = 62;
  photos.slice(0, 6).forEach((photo, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = MARGIN + col * (cardW + gap);
    const y = 46 + row * (cardH + gap);
    doc.setFillColor(...WHITE);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.3);
    doc.rect(x, y, cardW, cardH, 'FD');
    const drawn = drawPhoto(doc, photo.image, x + 2, y + 2, cardW - 4, cardH - 14);
    if (!drawn) return;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...INK);
    doc.text(String(photo.label || '').slice(0, 40), x + 3, y + cardH - 4);
  });
}

function peoplePage(doc, recap, badgesByUser) {
  doc.addPage();
  paint(doc);
  kicker(doc, 'Who was there', MARGIN, 26);
  text(doc, 'The people who made the trip.', MARGIN, 35, { size: 10, color: MUTED });

  const members = recap.members || [];
  if (!members.length) {
    text(doc, 'No travelers on this trip.', MARGIN, 48, { size: 10, color: MUTED });
    return;
  }

  let y = 46;
  for (const member of members) {
    if (y > PAGE_H - 44) {
      doc.addPage();
      paint(doc);
      y = 26;
    }
    rule(doc, y);
    y += 10;

    doc.setFillColor(...TERRA);
    doc.circle(MARGIN + 8, y + 2, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...WHITE);
    doc.text(initialsOf(member.name), MARGIN + 8, y + 4, { align: 'center' });

    const x = MARGIN + 22;
    const width = CONTENT_W - 22;
    text(doc, member.name, x, y + 1, { bold: true, size: 12 });

    const meta = [
      ROLE_LABELS[member.role] || 'Traveler',
      `${member.stops} ${member.stops === 1 ? 'stop' : 'stops'} of their own`,
      member.places.length ? `${member.places.length} ${member.places.length === 1 ? 'place' : 'places'}` : '',
    ].filter(Boolean).join('  ·  ');
    text(doc, meta, x, y + 6, { size: 8, color: MUTED });

    let line = y + 12;
    if (member.places.length) {
      const places = wrap(doc, member.places.join(' · '), width, 8.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...INK);
      doc.text(places.slice(0, 2), x, line);
      line += places.slice(0, 2).length * 4.2;
    }

    const badges = member.user_id ? badgesByUser.get(member.user_id) : null;
    if (badges && badges.count) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...TERRA);
      doc.text(`${badges.line}`, x, line + 3.5);
      line += 4;
    }

    y = Math.max(line + 10, y + 26);
  }
}

function daysPage(doc, recap) {
  doc.addPage();
  paint(doc);
  kicker(doc, 'Day by day', MARGIN, 26);
  text(doc, 'The trip as it happened.', MARGIN, 35, { size: 10, color: MUTED });

  let y = 46;
  const days = recap.days || [];
  if (!days.length) {
    text(doc, 'No dated itinerary entries on this trip.', MARGIN, y, { size: 10, color: MUTED });
    return;
  }

  for (const day of days) {
    if (y > PAGE_H - 40) {
      doc.addPage();
      paint(doc);
      y = 26;
    }
    rule(doc, y);
    y += 6;
    text(doc, day.label, MARGIN, y, { bold: true, size: 11 });
    y += 6;
    for (const item of day.items) {
      if (y > PAGE_H - 26) {
        doc.addPage();
        paint(doc);
        y = 26;
      }
      const when = item.time ? `${item.time}  ` : '';
      const line = `${when}${item.title}${item.place ? `  ·  ${item.place}` : ''}`;
      const lines = wrap(doc, line, CONTENT_W - 4, 9.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(...INK);
      doc.text(lines.slice(0, 2), MARGIN + 4, y);
      y += lines.slice(0, 2).length * 4.8 + 1.6;
    }
    y += 4;
  }
}

function footers(doc) {
  const total = doc.getNumberOfPages();
  for (let page = 2; page <= total; page += 1) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text('Made with TOGETTHERE', MARGIN, PAGE_H - 12);
    doc.text(`${page} / ${total}`, PAGE_W - MARGIN, PAGE_H - 12, { align: 'right' });
  }
}

export async function renderTripMemoryPdf(recap, badgesByUser = new Map()) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.setProperties({ title: `${recap.gathering.name} - trip memories`, creator: 'TOGETTHERE' });

  const [hero, ...placeImages] = await Promise.all([
    fetchImage(recap.gathering.cover_image),
    ...(recap.place_photos || []).slice(0, 6).map((p) => fetchImage(p.url)),
  ]);

  const photos = (recap.place_photos || [])
    .slice(0, 6)
    .map((photo, index) => ({ label: photo.label, image: placeImages[index] }))
    .filter((photo) => photo.image);

  paint(doc);
  coverPage(doc, recap, hero);
  mapPage(doc, recap);
  postcardsPage(doc, recap, photos);
  peoplePage(doc, recap, badgesByUser);
  daysPage(doc, recap);
  footers(doc);

  return new Uint8Array(doc.output('arraybuffer'));
}