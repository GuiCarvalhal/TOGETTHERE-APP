// The trip memories PDF: the public keepsake of a finished trip.
//
// Journey only. It carries no money of any kind — the numbers belong to the
// private financial statement e-mail, never to a document anyone can open from
// a link. Layout: cover, the spirit of the trip (written by the agent), the
// region you covered on a real map, postcards of the places, who was there with
// their faces, the awards of this trip and the trip day by day, with the place
// photo and the faces of whoever went.
//
// Everything visual degrades on its own: a missing photo leaves its frame, a
// tile that does not answer leaves the route sketch. The document never breaks
// because one image did.

import { jsPDF } from 'npm:jspdf@4.0.0';

const TERRA = [224, 92, 72];
const TERRA_DEEP = [200, 74, 55];
const INK = [18, 29, 43];
const MUTED = [85, 95, 109];
const CREAM = [248, 246, 241];
const BORDER = [217, 212, 201];
const WHITE = [255, 255, 255];
const SAND = [243, 236, 226];

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 20;
const CONTENT_W = PAGE_W - MARGIN * 2;
const TILE_PX = 256;

const ROLE_LABELS = { owner: 'Organizer', admin: 'Admin', member: 'Member', viewer: 'Viewer' };

// The ink ring, the app's only award model: a seal whose rim deepens with the
// level, with the level numeral stamped on its face.
const RING = {
  1: { rim: [231, 168, 153], disc: [251, 237, 231], ink: [166, 80, 60] },
  2: { rim: [226, 141, 121], disc: [249, 227, 217], ink: [156, 70, 52] },
  3: { rim: [224, 92, 72], disc: [247, 218, 206], ink: [142, 59, 42] },
  4: { rim: [201, 73, 47], disc: [242, 203, 187], ink: [124, 50, 33] },
  5: { rim: [169, 58, 36], disc: [236, 183, 166], ink: [107, 42, 27] },
  6: { rim: [138, 45, 27], disc: [225, 158, 138], ink: [87, 33, 15] },
};
const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI'];

// ── Small drawing helpers ───────────────────────────────────────────────────
function paint(doc) {
  doc.setFillColor(...CREAM);
  doc.rect(0, 0, PAGE_W, PAGE_H, 'F');
}

function text(doc, value, x, y, opts = {}) {
  doc.setFont('helvetica', opts.bold ? 'bold' : opts.italic ? 'italic' : 'normal');
  doc.setFontSize(opts.size || 10);
  doc.setTextColor(...(opts.color || INK));
  doc.text(String(value || ''), x, y, opts.align ? { align: opts.align } : undefined);
}

function wrap(doc, value, width, size, bold = false) {
  doc.setFont('helvetica', bold ? 'bold' : 'normal');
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

function frame(doc, x, y, w, h, radius = 3) {
  doc.setFillColor(...WHITE);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.roundedRect(x, y, w, h, radius, radius, 'FD');
}

function initialsOf(name) {
  return String(name || '?')
    .split(/\s+/)
    .map((part) => part[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function firstName(name) {
  return String(name || '').trim().split(/\s+/)[0] || 'Someone';
}

function drawSeal(doc, cx, cy, r, level) {
  const tone = RING[Math.min(Math.max(level, 1), 6)] || RING[1];
  doc.setFillColor(...tone.rim);
  doc.circle(cx, cy, r, 'F');
  doc.setFillColor(...tone.disc);
  doc.circle(cx, cy, r * 0.84, 'F');
  doc.setDrawColor(...tone.ink);
  doc.setLineWidth(0.22);
  try {
    doc.setLineDashPattern([0.45, 0.7], 0);
    doc.circle(cx, cy, r * 0.72, 'S');
    doc.setLineDashPattern([], 0);
  } catch {
    // Dashes are decoration; a plain rim is fine.
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(Math.max(4.5, r * 1.05));
  doc.setTextColor(...tone.ink);
  doc.text(NUMERALS[Math.min(Math.max(level, 1), 6) - 1], cx, cy + r * 0.26, { align: 'center' });
}

// ── Images ─────────────────────────────────────────────────────────────────
function toBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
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
    return { dataUrl: `data:${contentType};base64,${toBase64(bytes)}`, format, size: imageSize(bytes, format) };
  } catch {
    return null;
  }
}

// One fetch per URL, shared by every page that shows the same picture.
async function loadImages(urls) {
  const unique = [...new Set((urls || []).filter(Boolean))];
  const results = await Promise.all(unique.map((url) => fetchImage(url)));
  const cache = new Map();
  unique.forEach((url, index) => {
    if (results[index]) cache.set(url, results[index]);
  });
  return cache;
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

// A face, cut into a circle. Without a photo the disc keeps the initials, so a
// row of travelers always reads as people and never as empty holes.
function drawAvatar(doc, image, cx, cy, r, name) {
  doc.setFillColor(...TERRA);
  doc.circle(cx, cy, r, 'F');
  if (image) {
    let clipped = false;
    try {
      doc.saveGraphicsState();
      doc.circle(cx, cy, r, null);
      doc.clip();
      clipped = true;
    } catch {
      clipped = false;
    }
    try {
      const ratio = image.size && image.size.h ? image.size.w / image.size.h : 1;
      let w = r * 2;
      let h = w / ratio;
      if (h < r * 2) {
        h = r * 2;
        w = h * ratio;
      }
      doc.addImage(image.dataUrl, image.format, cx - w / 2, cy - h / 2, w, h);
    } catch {
      // Keep the plain disc.
    }
    if (clipped) {
      try { doc.restoreGraphicsState(); } catch { /* state already restored */ }
    }
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(Math.max(4, r * 1.15));
    doc.setTextColor(...WHITE);
    doc.text(initialsOf(name), cx, cy + r * 0.32, { align: 'center' });
  }
  doc.setDrawColor(...WHITE);
  doc.setLineWidth(0.45);
  doc.circle(cx, cy, r, 'S');
}

function drawAvatarStack(doc, people, rightX, cy, r) {
  const shown = people.slice(0, 5);
  let cx = rightX - r;
  for (let i = shown.length - 1; i >= 0; i -= 1) {
    drawAvatar(doc, shown[i].image, cx, cy, r, shown[i].name);
    cx -= r * 1.75;
  }
}

// ── The map ────────────────────────────────────────────────────────────────
function lngToWorld(lng, zoom) {
  return ((lng + 180) / 360) * TILE_PX * 2 ** zoom;
}

function latToWorld(lat, zoom) {
  const rad = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * TILE_PX * 2 ** zoom;
}

// Which tiles cover this trip, and at which zoom, so every place fits with a
// little air around it.
function planMap(places, widthPx, heightPx) {
  let zoom = 13;
  for (; zoom > 1; zoom -= 1) {
    const xs = places.map((p) => lngToWorld(p.lng, zoom));
    const ys = places.map((p) => latToWorld(p.lat, zoom));
    const spanX = Math.max(...xs) - Math.min(...xs);
    const spanY = Math.max(...ys) - Math.min(...ys);
    if (spanX <= widthPx * 0.8 && spanY <= heightPx * 0.8) break;
  }
  const xs = places.map((p) => lngToWorld(p.lng, zoom));
  const ys = places.map((p) => latToWorld(p.lat, zoom));
  const originX = (Math.min(...xs) + Math.max(...xs)) / 2 - widthPx / 2;
  const originY = (Math.min(...ys) + Math.max(...ys)) / 2 - heightPx / 2;
  const max = 2 ** zoom;
  const tiles = [];
  for (let tx = Math.floor(originX / TILE_PX); tx <= Math.floor((originX + widthPx) / TILE_PX); tx += 1) {
    for (let ty = Math.floor(originY / TILE_PX); ty <= Math.floor((originY + heightPx) / TILE_PX); ty += 1) {
      if (ty < 0 || ty >= max) continue;
      tiles.push({ x: ((tx % max) + max) % max, y: ty, px: tx * TILE_PX, py: ty * TILE_PX });
    }
  }
  return { zoom, originX, originY, tiles: tiles.slice(0, 16), widthPx, heightPx };
}

async function fetchTiles(plan) {
  const entries = await Promise.all(
    plan.tiles.map(async (tile) => {
      const key = `${tile.x}/${tile.y}`;
      try {
        const res = await fetch(`https://tile.openstreetmap.org/${plan.zoom}/${tile.x}/${tile.y}.png`, {
          headers: { 'User-Agent': 'TOGETTHERE trip memories (https://togethere.app)' },
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) return [key, null];
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (!bytes.length || bytes[0] !== 0x89) return [key, null];
        return [key, { dataUrl: `data:image/png;base64,${toBase64(bytes)}`, format: 'PNG' }];
      } catch {
        return [key, null];
      }
    }),
  );
  return new Map(entries.filter(([, image]) => image));
}

function drawTiledMap(doc, plan, tiles, boxX, boxY, boxW, boxH) {
  const scale = boxW / plan.widthPx;
  let clipped = false;
  try {
    doc.saveGraphicsState();
    doc.rect(boxX, boxY, boxW, boxH, null);
    doc.clip();
    clipped = true;
  } catch {
    clipped = false;
  }
  let drawn = 0;
  for (const tile of plan.tiles) {
    const image = tiles.get(`${tile.x}/${tile.y}`);
    if (!image) continue;
    try {
      doc.addImage(
        image.dataUrl,
        'PNG',
        boxX + (tile.px - plan.originX) * scale,
        boxY + (tile.py - plan.originY) * scale,
        TILE_PX * scale,
        TILE_PX * scale,
      );
      drawn += 1;
    } catch {
      // A single unreadable tile never costs the map.
    }
  }
  if (clipped) {
    try { doc.restoreGraphicsState(); } catch { /* state already restored */ }
  }
  return drawn;
}

// The fallback: a route sketch on a dot grid, so the page still reads as a map
// when no tile answers.
function drawSketchMap(doc, places, boxX, boxY, boxW, boxH) {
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
}

// ── Pages ──────────────────────────────────────────────────────────────────
function coverPage(doc, recap, hero) {
  doc.setFillColor(...TERRA);
  doc.rect(0, 0, PAGE_W, 78, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(0, 0, 0);
  doc.text('TOGETTHERE', MARGIN, 20);
  doc.setFontSize(7);
  doc.text('TRIP MEMORIES', MARGIN, 26);

  const titleLines = wrap(doc, recap.gathering.name, CONTENT_W, 25, true);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(25);
  doc.setTextColor(0, 0, 0);
  doc.text(titleLines.slice(0, 3), MARGIN, 48);

  let y = 90;
  const sub = [recap.dates.label, recap.destination_line].filter(Boolean).join('  ·  ');
  if (sub) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(...MUTED);
    doc.text(wrap(doc, sub, CONTENT_W, 11), MARGIN, y);
    y += 12;
  }

  if (hero) {
    const boxH = 98;
    frame(doc, MARGIN, y, CONTENT_W, boxH, 4);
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
    text(doc, stat.value, x, y + 9, { bold: true, size: 17 });
  });

  y += 26;
  if (recap.cities.length) {
    kicker(doc, 'Where you went', MARGIN, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...INK);
    doc.text(wrap(doc, recap.cities.slice(0, 14).join(' · '), CONTENT_W, 10), MARGIN, y + 8);
    y += 8 + wrap(doc, recap.cities.slice(0, 14).join(' · '), CONTENT_W, 10).length * 5;
  }

  if (y < PAGE_H - 30) {
    doc.setDrawColor(...TERRA);
    doc.setLineWidth(0.6);
    doc.line(MARGIN, y + 6, MARGIN + 18, y + 6);
    text(doc, 'togethere.app', MARGIN, y + 13, { size: 8.5, color: MUTED });
  }
}

function spiritPage(doc, spirit, people) {
  doc.addPage();
  paint(doc);
  kicker(doc, 'The spirit of this trip', MARGIN, 26);

  let y = 42;
  const titleLines = wrap(doc, spirit.title, CONTENT_W, 20, true);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...TERRA_DEEP);
  doc.text(titleLines.slice(0, 3), MARGIN, y);
  y += titleLines.slice(0, 3).length * 8.6 + 6;

  for (const paragraph of (spirit.paragraphs || []).slice(0, 3)) {
    const lines = wrap(doc, paragraph, CONTENT_W, 10.5);
    if (y + lines.length * 5.4 > PAGE_H - 60) break;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.setTextColor(...INK);
    doc.text(lines, MARGIN, y);
    y += lines.length * 5.4 + 5;
  }

  const highlights = (spirit.highlights || []).slice(0, 3).filter(Boolean);
  if (highlights.length) {
    y += 4;
    kicker(doc, 'What this trip was made of', MARGIN, y);
    y += 8;
    highlights.forEach((highlight) => {
      doc.setFillColor(...TERRA);
      doc.circle(MARGIN + 1.4, y - 1.4, 1.4, 'F');
      const lines = wrap(doc, highlight, CONTENT_W - 8, 10);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(...INK);
      doc.text(lines.slice(0, 2), MARGIN + 6, y);
      y += lines.slice(0, 2).length * 5 + 3;
    });
  }

  if (people.length) {
    const stackY = PAGE_H - 40;
    rule(doc, stackY - 10);
    kicker(doc, 'The people who made it', MARGIN, stackY - 3);
    let cx = MARGIN + 5;
    people.slice(0, 14).forEach((person) => {
      drawAvatar(doc, person.image, cx, stackY + 6, 5, person.name);
      cx += 9;
    });
  }
}

function mapPage(doc, recap, plan, tiles) {
  doc.addPage();
  paint(doc);

  const places = recap.places || [];
  const boxX = MARGIN;
  const boxY = 46;
  const boxW = CONTENT_W;
  const boxH = 112;

  if (!places.length) {
    kicker(doc, 'The region you covered', MARGIN, 26);
    text(doc, 'No mapped places on this trip.', MARGIN, 60, { size: 10, color: MUTED });
    return;
  }

  // The tiles first, so the cream of the page can tidy whatever spilled outside
  // the frame before anything else is drawn.
  let drawn = 0;
  if (plan && tiles) {
    drawn = drawTiledMap(doc, plan, tiles, boxX, boxY, boxW, boxH);
  }
  if (drawn >= Math.min(2, (plan?.tiles || []).length)) {
    doc.setFillColor(...CREAM);
    doc.rect(0, 0, PAGE_W, boxY, 'F');
    doc.rect(0, boxY + boxH, PAGE_W, PAGE_H - boxY - boxH, 'F');
    doc.rect(0, boxY, boxX, boxH, 'F');
    doc.rect(boxX + boxW, boxY, PAGE_W - boxX - boxW, boxH, 'F');
  }

  kicker(doc, 'The region you covered', MARGIN, 26);
  text(doc, 'Every place the group passed through, in travel order.', MARGIN, 35, { size: 10, color: MUTED });

  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.4);
  doc.rect(boxX, boxY, boxW, boxH);

  if (drawn >= Math.min(2, (plan?.tiles || []).length)) {
    const scale = boxW / plan.widthPx;
    const project = (place) => ({
      x: Math.min(boxX + boxW - 3, Math.max(boxX + 3, boxX + (lngToWorld(place.lng, plan.zoom) - plan.originX) * scale)),
      y: Math.min(boxY + boxH - 3, Math.max(boxY + 3, boxY + (latToWorld(place.lat, plan.zoom) - plan.originY) * scale)),
    });
    doc.setDrawColor(...TERRA);
    doc.setLineWidth(0.7);
    for (let i = 1; i < places.length; i += 1) {
      const a = project(places[i - 1]);
      const b = project(places[i]);
      doc.line(a.x, a.y, b.x, b.y);
    }
    places.forEach((place, i) => {
      const point = project(place);
      doc.setFillColor(...WHITE);
      doc.circle(point.x, point.y, 3.9, 'F');
      doc.setFillColor(...TERRA);
      doc.circle(point.x, point.y, 3.2, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.6);
      doc.setTextColor(...WHITE);
      doc.text(String(i + 1), point.x, point.y + 0.9, { align: 'center' });
    });
    doc.setFillColor(...WHITE);
    doc.rect(boxX + boxW - 40, boxY + boxH - 6, 40, 6, 'F');
    text(doc, '© OpenStreetMap', boxX + boxW - 2, boxY + boxH - 1.8, { size: 5.2, color: MUTED, align: 'right' });
  } else {
    drawSketchMap(doc, places, boxX, boxY, boxW, boxH);
  }

  let y = boxY + boxH + 12;
  kicker(doc, 'Places visited', MARGIN, y);
  y += 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  places.slice(0, 34).forEach((place, i) => {
    if (y > PAGE_H - 24) return;
    const name = String(place.full_name || place.name || '').slice(0, 58);
    const country = place.country ? `  ·  ${place.country}` : '';
    doc.setTextColor(...INK);
    doc.text(`${i + 1}. ${name}${country}`, MARGIN, y);
    y += 5.2;
  });
}

function postcardsPage(doc, photos) {
  if (!photos.length) return;
  doc.addPage();
  paint(doc);
  kicker(doc, 'Postcards', MARGIN, 26);
  text(doc, 'The places you saved along the way.', MARGIN, 35, { size: 10, color: MUTED });

  const gap = 6;
  const cardW = (CONTENT_W - gap) / 2;
  const cardH = 66;
  photos.slice(0, 6).forEach((photo, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = MARGIN + col * (cardW + gap);
    const y = 46 + row * (cardH + gap);
    frame(doc, x, y, cardW, cardH, 3);
    const drawn = drawPhoto(doc, photo.image, x + 2, y + 2, cardW - 4, cardH - 14);
    if (!drawn) return;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...INK);
    doc.text(String(photo.label || '').slice(0, 40), x + 3, y + cardH - 4);
  });
}

function peoplePage(doc, recap, badgesByUser, avatars) {
  doc.addPage();
  paint(doc);
  kicker(doc, 'Who was there', MARGIN, 26);
  text(doc, 'The people who made the trip.', MARGIN, 35, { size: 10, color: MUTED });

  const members = recap.members || [];
  if (!members.length) {
    text(doc, 'No travelers on this trip.', MARGIN, 48, { size: 10, color: MUTED });
    return;
  }

  let y = 48;
  for (const member of members) {
    if (y > PAGE_H - 46) {
      doc.addPage();
      paint(doc);
      y = 26;
    }
    rule(doc, y - 4);
    const avatar = member.photo ? avatars.get(member.photo) : null;
    drawAvatar(doc, avatar, MARGIN + 9, y + 10, 8.5, member.name);

    const badges = member.user_id ? badgesByUser.get(member.user_id) : null;
    const seals = badges?.top?.slice(0, 3) || [];
    const textW = CONTENT_W - 24 - (seals.length ? 30 : 0);

    const x = MARGIN + 23;
    text(doc, member.name, x, y + 5, { bold: true, size: 12 });
    const meta = [
      ROLE_LABELS[member.role] || 'Traveler',
      `${member.stops} ${member.stops === 1 ? 'stop' : 'stops'} of their own`,
      member.places.length ? `${member.places.length} ${member.places.length === 1 ? 'place' : 'places'}` : '',
    ].filter(Boolean).join('  ·  ');
    text(doc, meta, x, y + 11, { size: 8, color: MUTED });

    let line = y + 17;
    if (member.places.length) {
      const places = wrap(doc, member.places.join(' · '), textW, 8.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...INK);
      doc.text(places.slice(0, 2), x, line);
      line += places.slice(0, 2).length * 4.2;
    }
    if (badges && badges.count) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...TERRA_DEEP);
      doc.text(String(badges.line).slice(0, 70), x, line + 3.5);
    }

    if (seals.length) {
      let sealX = PAGE_W - MARGIN - 4.5;
      seals.forEach((seal) => {
        drawSeal(doc, sealX, y + 11, 4.5, seal.level);
        sealX -= 10.5;
      });
    }

    y = Math.max(line + 12, y + 28);
  }
}

// The awards of THIS trip, read only from the journey: who went furthest, who
// logged the most, who stayed the longest. No money, no ranking by spending.
function tripAwards(members) {
  const awards = [];
  const add = (id, label, valueOf, unit) => {
    const scored = members
      .map((member) => ({ member, value: valueOf(member) }))
      .filter((entry) => entry.value > 0)
      .sort((a, b) => b.value - a.value);
    if (!scored.length) return;
    const top = scored[0].value;
    const winners = scored.filter((entry) => entry.value === top).slice(0, 3).map((entry) => firstName(entry.member.name));
    awards.push({ id, label, winners, value: top, unit });
  };
  add('explorer', 'Most places explored', (m) => m.places.length, 'places');
  add('route', 'Busiest route', (m) => m.stops, 'stops');
  add('air', 'Most time in the air', (m) => m.flights, 'flights');
  add('stay', 'Longest stays', (m) => m.stays, 'stays');
  add('story', 'Kept the notes', (m) => m.notes, 'notes');
  return awards.slice(0, 5);
}

function awardsPage(doc, recap, badgesByUser, avatars) {
  const awards = tripAwards(recap.members || []);
  if (!awards.length) return;
  doc.addPage();
  paint(doc);
  kicker(doc, 'Awards of this trip', MARGIN, 26);
  text(doc, 'What the group did with the days it had.', MARGIN, 35, { size: 10, color: MUTED });

  const colW = CONTENT_W / 3;
  const rowH = 52;
  awards.forEach((award, index) => {
    const col = index % 3;
    const row = Math.floor(index / 3);
    const x = MARGIN + col * colW;
    const y = 50 + row * rowH;
    drawSeal(doc, x + colW / 2 - 4, y + 9, 9, 3 + (index % 3));
    const labelLines = wrap(doc, award.label, colW - 8, 8.5, true);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...INK);
    doc.text(labelLines.slice(0, 2), x + 4, y + 26);
    const winners = wrap(doc, award.winners.join(' · '), colW - 8, 8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...TERRA_DEEP);
    doc.text(winners.slice(0, 2), x + 4, y + 26 + labelLines.slice(0, 2).length * 4.6);
  });

  // The shelf: what each person carries beyond this trip, as their own seals.
  let y = 50 + Math.ceil(awards.length / 3) * rowH + 6;
  if (y > PAGE_H - 50) {
    doc.addPage();
    paint(doc);
    y = 26;
  }
  kicker(doc, 'The badge shelf', MARGIN, y);
  y += 9;

  for (const member of recap.members || []) {
    const badges = member.user_id ? badgesByUser.get(member.user_id) : null;
    const seals = badges?.top || [];
    if (!seals.length) continue;
    if (y > PAGE_H - 26) {
      doc.addPage();
      paint(doc);
      y = 26;
    }
    const avatar = member.photo ? avatars.get(member.photo) : null;
    drawAvatar(doc, avatar, MARGIN + 4, y + 3, 4, member.name);
    text(doc, firstName(member.name), MARGIN + 11, y + 4.5, { bold: true, size: 9.5 });
    let sealX = MARGIN + 46;
    seals.forEach((seal) => {
      drawSeal(doc, sealX, y + 3, 4, seal.level);
      text(doc, String(seal.label).slice(0, 14), sealX + 6, y + 2.2, { size: 7 });
      text(doc, String(seal.levelName || ''), sealX + 6, y + 6.4, { size: 6.4, color: MUTED });
      sealX += 46;
    });
    y += 12;
  }
}

function daysPage(doc, recap, avatars) {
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

  const memberByUserId = new Map((recap.members || []).map((m) => [m.user_id, m]));

  for (const day of days) {
    if (y > PAGE_H - 44) {
      doc.addPage();
      paint(doc);
      y = 26;
    }
    doc.setFillColor(...TERRA);
    doc.roundedRect(MARGIN, y - 4, 36, 7.5, 3.75, 3.75, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...WHITE);
    doc.text(day.label, MARGIN + 18, y + 0.9, { align: 'center' });
    y += 10;

    for (const item of day.items) {
      const thumb = item.place_photo ? avatars.get(`photo:${item.place_photo}`) : null;
      const people = (item.attendee_ids || [])
        .map((id) => memberByUserId.get(id))
        .filter(Boolean)
        .map((member) => ({ name: member.name, image: member.photo ? avatars.get(member.photo) : null }));
      const rowH = thumb ? 23 : 13;
      if (y + rowH > PAGE_H - 20) {
        doc.addPage();
        paint(doc);
        y = 26;
      }

      if (thumb) {
        doc.setFillColor(...SAND);
        doc.roundedRect(MARGIN, y, 20, 20, 2.5, 2.5, 'F');
        drawPhoto(doc, thumb, MARGIN + 1, y + 1, 18, 18);
      }

      const textX = MARGIN + (thumb ? 25 : 2);
      const textW = CONTENT_W - (thumb ? 25 : 2) - (people.length ? 26 : 0);
      const titleLines = wrap(doc, `${item.time ? `${item.time}  ` : ''}${item.title}`, textW, 10, true);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(...INK);
      doc.text(titleLines.slice(0, 2), textX, y + (thumb ? 6 : 5));
      if (item.place) {
        const placeLines = wrap(doc, item.place, textW, 8);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(...MUTED);
        doc.text(placeLines.slice(0, 1), textX, y + (thumb ? 12 : 10));
      }
      if (people.length) {
        drawAvatarStack(doc, people, PAGE_W - MARGIN, y + (thumb ? 8 : 5), 2.6);
      }
      y += rowH;
    }
    y += 5;
  }
}

function footers(doc) {
  const total = doc.getNumberOfPages();
  for (let page = 2; page <= total; page += 1) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text('Made with TOGETTHERE  ·  togethere.app', MARGIN, PAGE_H - 12);
    doc.text(`${page} / ${total}`, PAGE_W - MARGIN, PAGE_H - 12, { align: 'right' });
  }
}

// options: { spirit: { title, paragraphs, highlights } | null }
export async function renderTripMemoryPdf(recap, badgesByUser = new Map(), options = {}) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.setProperties({ title: `${recap.gathering.name} - trip memories`, creator: 'TOGETTHERE' });

  const members = recap.members || [];
  const dayPhotos = [];
  for (const day of recap.days || []) {
    for (const item of day.items) {
      if (item.place_photo) dayPhotos.push(item.place_photo);
    }
  }

  const images = await loadImages([
    recap.gathering.cover_image,
    ...(recap.place_photos || []).map((p) => p.url),
    ...members.map((m) => m.photo),
    ...dayPhotos.slice(0, 14),
  ]);

  // Place photos are addressed by URL in the day list; keep them under one key
  // shape so a single lookup serves both pages.
  for (const url of [...new Set(dayPhotos)]) {
    const image = images.get(url);
    if (image) images.set(`photo:${url}`, image);
  }

  const people = members.map((member) => ({
    name: member.name,
    image: member.photo ? images.get(member.photo) : null,
  }));

  const hero = recap.gathering.cover_image ? images.get(recap.gathering.cover_image) : null;
  const photos = (recap.place_photos || [])
    .map((photo) => ({ label: photo.label, image: images.get(photo.url) }))
    .filter((photo) => photo.image);

  const places = recap.places || [];
  let plan = null;
  let tiles = null;
  if (places.length) {
    plan = planMap(places, 760, 500);
    tiles = await fetchTiles(plan);
  }

  paint(doc);
  coverPage(doc, recap, hero);
  if (options.spirit && options.spirit.title) spiritPage(doc, options.spirit, people);
  mapPage(doc, recap, plan, tiles);
  postcardsPage(doc, photos);
  peoplePage(doc, recap, badgesByUser, images);
  awardsPage(doc, recap, badgesByUser, images);
  daysPage(doc, recap, images);
  footers(doc);

  return new Uint8Array(doc.output('arraybuffer'));
}