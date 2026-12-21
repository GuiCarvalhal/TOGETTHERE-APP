import React, { useId } from 'react';

// An award is an ink ring, and an ink ring is the only award model: a circular
// seal whose rim deepens with the level, with the topic's own icon stamped
// inside and the level numeral on the bottom plate. Locked awards keep the same
// ring in neutral grey so the shape never changes between states.
const LEVELS = {
  1: { rim: '#E7A899', disc: '#FBEDE7', deep: '#F3D8CD', ink: '#A6503C' },
  2: { rim: '#E28D79', disc: '#F9E3D9', deep: '#F0CBBD', ink: '#9C4634' },
  3: { rim: '#E05C48', disc: '#F7DACE', deep: '#EFC0AF', ink: '#8E3B2A' },
  4: { rim: '#C9492F', disc: '#F2CBBB', deep: '#E7AC97', ink: '#7C3221' },
  5: { rim: '#A93A24', disc: '#ECB7A6', deep: '#DF9480', ink: '#6B2A1B' },
  6: { rim: '#8A2D1B', disc: '#E19E8A', deep: '#CE7A64', ink: '#57210F' },
};

const LOCKED = { rim: '#CFC6BC', disc: '#F5F1EB', deep: '#EBE5DD', ink: '#9A938B' };

const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const FONT = { fontFamily: "'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif" };

export default function BadgeInkRing({ topic, level = 1, locked = false, className = '' }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const p = locked ? LOCKED : (LEVELS[level] || LEVELS[1]);
  const Icon = topic?.Icon;
  const numeral = NUMERALS[Math.min(Math.max(level, 1), NUMERALS.length) - 1];

  return (
    <svg
      viewBox="0 0 100 100"
      className={`w-full h-auto block ${className}`}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${uid}-disc`} x1="0" y1="0" x2="0.45" y2="1">
          <stop offset="0" stopColor={p.disc} />
          <stop offset="1" stopColor={p.deep} />
        </linearGradient>
      </defs>

      {/* ink rim + perforated edge */}
      <circle cx="50" cy="50" r="48" fill={p.rim} />
      <circle cx="50" cy="50" r="48" fill="none" stroke="#FFF9F5" strokeOpacity="0.6" strokeWidth="1" strokeDasharray="1.6 2.8" />

      {/* stamp face */}
      <circle cx="50" cy="50" r="41" fill={`url(#${uid}-disc)`} />
      <circle cx="50" cy="50" r="41" fill="none" stroke={p.rim} strokeOpacity="0.3" strokeWidth="1" />
      <circle cx="50" cy="50" r="36" fill="none" stroke={p.ink} strokeOpacity="0.12" strokeWidth="0.9" strokeDasharray="2.4 3.2" />

      {Icon ? <Icon x="30" y="24" width="40" height="40" strokeWidth="2.1" color={p.ink} /> : null}

      <rect x="31" y="69" width="38" height="14" rx="7" fill="#FFF9F5" opacity="0.96" />
      <text
        x="50"
        y="79.5"
        textAnchor="middle"
        fontSize="9"
        fontWeight="800"
        letterSpacing="1"
        style={{ ...FONT, fill: p.ink }}
      >
        {numeral}
      </text>
    </svg>
  );
}