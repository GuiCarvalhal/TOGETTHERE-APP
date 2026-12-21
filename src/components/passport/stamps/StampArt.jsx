import React, { useId } from 'react';
import { LANDMARKS } from '@/components/passport/stamps/landmarks';
import { paletteFor } from '@/components/passport/stamps/palettes';
import { flagEmoji } from '@/lib/passport';

// Renders one passport stamp as pure SVG: a country's landmark inside a
// postmark card — the passport's only frame, shared by the visited collection
// and the bucket list, so a stamp always reads as the same collectible.
//
// Countries without art yet still render inside a fully coloured card with
// their flag, so the wall never looks broken.
const FONT = { fontFamily: "'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif" };

function labelFor(code, name) {
  const upper = String(name || code || '').toUpperCase();
  return upper.length > 14 ? String(code || '').toUpperCase() : upper;
}

// A country may carry several landmark variants (Italy, France). The variant is
// picked from the stamp's own seed — country plus its date — so a stamp never
// changes between renders, while different trips can show different monuments.
function artFor(code, seed) {
  const entry = LANDMARKS[code];
  if (!entry) return null;
  if (!Array.isArray(entry)) return entry;
  let h = 0;
  for (const ch of String(seed || code)) h = (h * 31 + ch.charCodeAt(0)) % 9973;
  return entry[h % entry.length];
}

function Art({ art, ink }) {
  return (
    <g
      style={{ color: ink }}
      fill="none"
      stroke="currentColor"
      strokeWidth="4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {art}
    </g>
  );
}

function Flag({ code, ink, y = 58, size = 30 }) {
  return (
    <text x="50" y={y} textAnchor="middle" fontSize={size} style={{ ...FONT, fill: ink }}>
      {flagEmoji(code)}
    </text>
  );
}

// Small texture flecks: a few pale dots give the flat fills a printed feel
// without adding weight at stamp size.
function Flecks({ color }) {
  return (
    <g fill={color} opacity="0.22">
      <circle cx="20" cy="34" r="1.1" />
      <circle cx="28" cy="27" r="0.8" />
      <circle cx="82" cy="46" r="1" />
      <circle cx="74" cy="39" r="0.7" />
      <circle cx="38" cy="47" r="0.8" />
    </g>
  );
}

export default function StampArt({ code, name, caption = '', seed = '', className = '' }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const upper = String(code || '').toUpperCase();
  const p = paletteFor(upper);
  const art = artFor(upper, seed);
  const label = labelFor(upper, name);
  const cap = String(caption || '').toUpperCase();

  return (
    <svg
      viewBox="0 0 100 100"
      className={`w-full h-auto block overflow-visible ${className}`}
      role="img"
      aria-label={[name || upper, cap].filter(Boolean).join(' · ')}
    >
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0.5" y2="1">
          <stop offset="0" stopColor={p.top} />
          <stop offset="1" stopColor={p.bottom} />
        </linearGradient>
        <clipPath id={`${uid}-card`}><rect x="3" y="3" width="94" height="94" rx="12" /></clipPath>
      </defs>

      <rect x="2" y="2" width="96" height="96" rx="13" fill={p.rim} />
      <g clipPath={`url(#${uid}-card)`}>
        <rect x="3" y="3" width="94" height="94" fill={`url(#${uid}-sky)`} />
        <circle cx="27" cy="26" r="9.5" fill={p.sun} opacity="0.9" />
        <path d="M3 70q23 -8 47 -8t47 8v25H3z" fill={p.ground} />
        <path d="M3 78q23 -6 47 -6t47 6v18H3z" fill={p.accent} opacity="0.55" />
        <Flecks color={p.plate} />
        {art ? (
          <g transform="translate(24,8) scale(0.52)"><Art art={art} ink={p.ink} /></g>
        ) : <Flag code={upper} ink={p.ink} y={58} />}
      </g>
      {/* perforated edge + inner keyline */}
      <rect x="3" y="3" width="94" height="94" rx="12" fill="none" stroke={p.plate} strokeOpacity="0.55" strokeWidth="1" strokeDasharray="4 3" />
      <rect x="8" y="8" width="84" height="84" rx="9" fill="none" stroke={p.rim} strokeOpacity="0.22" strokeWidth="0.8" />

      <rect x="13" y="68" width="74" height="14" rx="7" fill={p.plate} />
      <text x="50" y="77.5" textAnchor="middle" fontSize="8.4" fontWeight="800" letterSpacing="0.6" style={{ ...FONT, fill: p.ink }}>
        {label}
      </text>
      <text x="50" y="90" textAnchor="middle" fontSize="5.4" fontWeight="800" letterSpacing="1.1" style={{ ...FONT, fill: p.plate, opacity: 0.92 }}>
        {cap}
      </text>
    </svg>
  );
}