import React from 'react';

// Stamp art library — one hand-drawn landmark silhouette per country, authored
// as plain SVG inside a 100×100 box (ground line near y=94). The postmark frame
// reuses this art, so adding a country is one entry here and nothing else.
//
// Styling is inherited from the stamp frame: the art group sets the pen (stroke
// currentColor, round caps), and the few solid accents below opt in with
// fill="currentColor" stroke="none".
//
// Any country without an entry falls back to its flag inside the same frame, so
// the library grows one drawing at a time without breaking the wall.

const solid = { fill: 'currentColor', stroke: 'none' };

export const LANDMARKS = {
  // Statue of Liberty
  US: (
    <g>
      <path d="M28 94h44" />
      <path d="M36 94V82h28v12" />
      <path d="M44 82c-1-13 2-24 5-31m7 31c1-13-2-24-5-31" />
      <circle cx="50" cy="39" r="6" />
      <path d="M44 35l-4-6M50 33v-7M56 35l4-6" />
      <path d="M57 50l12-18" />
      <path d="M66 32h7" />
      <path d="M69 32c-2-3-1-6 1-9 2 3 3 6 1 9z" style={solid} />
      <path d="M41 54h-6v16h6" />
    </g>
  ),
  // Christ the Redeemer over the ridge
  BR: (
    <g>
      <path d="M4 94l22-40 14 18 14-34 18 32 12-12 12 36" />
      <circle cx="54" cy="14" r="4" />
      <path d="M54 18v24" />
      <path d="M42 25h24" />
      <path d="M54 42l-5 6m5-6l5 6" />
    </g>
  ),
  // Eiffel Tower
  FR: (
    <g>
      <path d="M50 6v14" />
      <path d="M42 22h16" />
      <path d="M45 22c1 12 0 22-3 32m13-32c-1 12 0 22 3 32" />
      <path d="M39 54h22" />
      <path d="M41 54c-2 14-5 26-9 40m27-40c2 14 5 26 9 40" />
      <path d="M36 74h28" />
      <path d="M44 63l12 8m-12 0l12-8" />
      <path d="M30 94h40" />
    </g>
  ),
  // Colosseum
  IT: (
    <g>
      <path d="M10 94V56a40 28 0 0 1 80 0v38" />
      <path d="M8 72h84" />
      <path d="M16 94V82a4 4 0 0 1 8 0v12M32 94V82a4 4 0 0 1 8 0v12M48 94V82a4 4 0 0 1 8 0v12M64 94V82a4 4 0 0 1 8 0v12M80 94V82a4 4 0 0 1 8 0v12" />
      <path d="M24 72V64a3.5 3.5 0 0 1 7 0v8M38 72V64a3.5 3.5 0 0 1 7 0v8M52 72V64a3.5 3.5 0 0 1 7 0v8M66 72V64a3.5 3.5 0 0 1 7 0v8" />
    </g>
  ),
  // Mt Fuji behind a torii gate
  JP: (
    <g>
      <path d="M4 94c14-26 30-44 46-44s32 18 46 44" />
      <path d="M30 94V60M70 94V60" />
      <path d="M22 58c10-4 46-4 56 0" />
      <path d="M28 71h44" />
    </g>
  ),
  // Pyramids under the sun
  EG: (
    <g>
      <path d="M46 44l30 50H16z" />
      <path d="M76 62l20 32H56z" />
      <circle cx="72" cy="24" r="8" />
      <path d="M6 94h88" />
    </g>
  ),
  // Taj Mahal
  IN: (
    <g>
      <path d="M14 94h72" />
      <path d="M26 82h48" />
      <path d="M34 82V52h32v30" />
      <path d="M50 52c-9 0-15 8-15 15h30c0-7-6-15-15-15z" />
      <path d="M50 37v-8" />
      <path d="M44 82V66a6 6 0 0 1 12 0v16" />
      <path d="M26 82V56M74 82V56" />
      <circle cx="26" cy="52" r="3" />
      <circle cx="74" cy="52" r="3" />
    </g>
  ),
  // Chichen Itza
  MX: (
    <g>
      <path d="M34 34h32l16 60H18z" />
      <path d="M40 34V24h20v10" />
      <path d="M50 24v-6" />
      <path d="M30 50h40M26 64h48M22 78h56" />
      <path d="M46 50v44M54 50v44" />
      <path d="M8 94h84" />
    </g>
  ),
  // Big Ben
  GB: (
    <g>
      <path d="M34 30h32v34H34z" />
      <path d="M31 30l19-18 19 18" />
      <path d="M50 12V5" />
      <circle cx="50" cy="44" r="9" />
      <path d="M50 44v-5M50 44l4 3" />
      <path d="M34 64h32v24H34z" />
      <path d="M28 88h44" />
      <path d="M20 94h60" />
    </g>
  ),
  // Sydney Opera House
  AU: (
    <g>
      <path d="M10 82c0-20 14-34 30-34-6 10-8 22-6 34z" />
      <path d="M36 82c0-20 14-34 30-34-6 10-8 22-6 34z" />
      <path d="M62 82c0-18 12-30 26-30-6 9-8 20-6 30z" />
      <path d="M6 82h88" />
      <path d="M16 94h26M54 94h28" />
    </g>
  ),
  // Burj Khalifa
  AE: (
    <g>
      <path d="M50 6v10" />
      <path d="M48 16h4l4 24 5 26 6 28H33l6-28 5-26z" />
      <path d="M40 54h20M36 72h28" />
      <path d="M20 94h60" />
    </g>
  ),
  // Table Mountain
  ZA: (
    <g>
      <path d="M6 94l22-40h44l22 40z" />
      <path d="M24 60c8-4 44-4 52 0" />
      <circle cx="76" cy="26" r="7" />
      <path d="M6 94h88" />
    </g>
  ),

  // ── Europe ────────────────────────────────────────────────────────────────
  // Belém Tower
  PT: (
    <g>
      <path d="M16 94h68" />
      <path d="M30 94V52h40v42" />
      <path d="M26 52h48" />
      <path d="M32 52V40h10v12M58 52V40h10v12" />
      <path d="M32 40l5-7 5 7M58 40l5-7 5 7" />
      <path d="M44 94V74a6 6 0 0 1 12 0v20" />
      <path d="M34 64h8M58 64h8" />
    </g>
  ),
  // Sagrada Família spires
  ES: (
    <g>
      <path d="M10 94h80" />
      <path d="M26 94V58l4-9 4 9v36" />
      <path d="M38 94V44l4-12 4 12v50" />
      <path d="M50 94V36l4-12 4 12v58" />
      <path d="M62 94V46l4-11 4 11v48" />
      <path d="M74 94V60l4-9 4 9v34" />
      <path d="M42 32v-6M54 24v-6M66 35v-6" />
    </g>
  ),
  // Brandenburg Gate
  DE: (
    <g>
      <path d="M12 94h76" />
      <path d="M18 60h64v10H18z" />
      <path d="M24 70v24M38 70v24M50 70v24M62 70v24M76 70v24" />
      <path d="M18 60V52h64v8" />
      <path d="M40 52V42h20v10" />
      <path d="M42 42c2-6 5-8 8-8s6 2 8 8" />
      <circle cx="50" cy="30" r="3" style={solid} />
    </g>
  ),
  // Windmill
  NL: (
    <g>
      <path d="M10 94h80" />
      <path d="M38 94V54h24l-3 40" />
      <path d="M42 94V76a8 6 0 0 1 16 0v18" />
      <circle cx="50" cy="48" r="4" />
      <path d="M50 48L28 26M50 48l22-22M50 48L28 70M50 48l22 22" />
      <path d="M34 32l-4-4M66 32l4-4M34 64l-4 4M66 64l4 4" />
    </g>
  ),
  // Parthenon
  GR: (
    <g>
      <path d="M10 94h80" />
      <path d="M14 54l36-20 36 20" />
      <path d="M16 54h68" />
      <path d="M22 94V60M34 94V60M46 94V60M58 94V60M70 94V60M78 94V60" />
      <path d="M16 88h68" />
    </g>
  ),
  // Matterhorn
  CH: (
    <g>
      <path d="M2 94l34-66 8 14 6-6 12 22 6-6 30 42z" />
      <path d="M2 94h96" />
      <path d="M36 28l-4 12 8 6-4 10 8 8" />
    </g>
  ),
  // Cliffs of Moher
  IE: (
    <g>
      <path d="M4 94V52h16l4 8h18l6 8h20l8 8h16v18" />
      <path d="M4 94h92" />
      <path d="M24 60v34M42 68v26M62 76v18" />
    </g>
  ),
  // Prague Castle
  CZ: (
    <g>
      <path d="M6 94h88" />
      <path d="M14 94V62h28v32" />
      <path d="M42 94V46h18v48" />
      <path d="M42 46l9-16 9 16" />
      <path d="M51 30V16" />
      <path d="M60 94V58h18v36" />
      <path d="M14 62h28M60 58h18" />
    </g>
  ),
  // Hallgrímskirkja
  IS: (
    <g>
      <path d="M8 94h84" />
      <path d="M32 94V58h6V42h6V26h12v16h6v16h6v36" />
      <path d="M44 26V12h12v14" />
      <path d="M44 42h12M38 58h24" />
      <path d="M46 94V82a4 4 0 0 1 8 0v12" />
    </g>
  ),
  // Fjord and peaks
  NO: (
    <g>
      <path d="M2 76l24-40 14 18 12-22 18 26 12-8 16 26" />
      <path d="M4 84h92" />
      <path d="M18 90h16M44 94h20M70 90h14" />
    </g>
  ),
  // Dubrovnik old town walls
  HR: (
    <g>
      <path d="M4 94h92" />
      <path d="M10 94V66h80v28" />
      <path d="M10 66h80" />
      <path d="M22 66V46h12v20M66 66V42h14v24" />
      <path d="M20 46h16M64 42h18" />
      <path d="M10 76h80" />
    </g>
  ),

  // ── Middle East & Africa ──────────────────────────────────────────────────
  // Mosque with minarets
  TR: (
    <g>
      <path d="M6 94h88" />
      <path d="M34 88V62a16 12 0 0 1 32 0v26" />
      <path d="M36 62a14 12 0 0 1 28 0" />
      <path d="M50 50v-6" />
      <path d="M22 94V40M22 48h6M22 40l3-7 3 7" />
      <path d="M78 94V40M78 48h-6M78 40l3-7 3 7" />
      <path d="M44 88V76a6 5 0 0 1 12 0v12" />
    </g>
  ),
  // Koutoubia minaret
  MA: (
    <g>
      <path d="M8 94h84" />
      <path d="M40 94V38h20v56" />
      <path d="M40 38h20l-4-8H44z" />
      <path d="M46 30V18h8v12" />
      <path d="M50 18V9" />
      <circle cx="50" cy="7" r="2.5" style={solid} />
      <path d="M40 54h20M40 68h20" />
      <path d="M46 94V82a4 4 0 0 1 8 0v12" />
    </g>
  ),
  // Dome of the Rock
  IL: (
    <g>
      <path d="M8 94h84" />
      <path d="M26 94V66h48v28" />
      <path d="M32 66a18 15 0 0 1 36 0" />
      <path d="M50 51v-9" />
      <circle cx="50" cy="39" r="3" style={solid} />
      <path d="M26 74h48" />
      <path d="M44 94V84a6 5 0 0 1 12 0v10" />
    </g>
  ),
  // Petra treasury
  JO: (
    <g>
      <path d="M4 94h92" />
      <path d="M14 94V46h72v48" />
      <path d="M30 94V60h40v34" />
      <path d="M34 60l8-9h16l8 9" />
      <path d="M36 94V74h8v20M56 94V74h8v20" />
      <path d="M44 74h12v20H44z" />
    </g>
  ),
  // Kilimanjaro
  TZ: (
    <g>
      <path d="M2 94l34-64 12 18 8-10 42 56z" />
      <path d="M32 42l8-12 8 12-4 5-4-7-4 7z" style={solid} />
      <path d="M2 94h96" />
    </g>
  ),
  // Acacia on the savanna
  KE: (
    <g>
      <path d="M6 94h88" />
      <path d="M50 94V54" />
      <path d="M50 58l-16 8M50 66l-14 10M50 58l16 8M50 66l14 10" />
      <path d="M24 54c8-10 44-10 52 0-8 5-44 5-52 0z" style={solid} />
      <circle cx="78" cy="28" r="7" />
    </g>
  ),

  // ── Asia ─────────────────────────────────────────────────────────────────
  // Wat with tiered roof
  TH: (
    <g>
      <path d="M8 94h84" />
      <path d="M28 94V58h44v36" />
      <path d="M26 58l24-18 24 18" />
      <path d="M50 40V20" />
      <path d="M42 26l8-10 8 10" />
      <path d="M44 94V78a6 5 0 0 1 12 0v16" />
      <path d="M32 70h36" />
    </g>
  ),
  // Bali split gate
  ID: (
    <g>
      <path d="M8 94h84" />
      <path d="M30 94V50h12v44" />
      <path d="M58 94V50h12v44" />
      <path d="M26 50h20l-4-9H30z" />
      <path d="M54 50h20l-4-9H58z" />
      <path d="M30 64h12M58 64h12" />
      <path d="M42 94V80h16v14" />
    </g>
  ),
  // Ha Long Bay karsts
  VN: (
    <g>
      <path d="M4 80c8-24 16-32 24-32s14 8 18 32" />
      <path d="M50 80c6-18 12-26 18-26s12 8 16 26" />
      <path d="M4 80h92" />
      <path d="M30 90h30l-4-6H34z" />
      <path d="M42 84V68l10 6v10" />
    </g>
  ),
  // Great Wall
  CN: (
    <g>
      <path d="M4 90c14-2 18-12 28-12s14 10 24 10 20-10 40-14" />
      <path d="M4 94h92" />
      <path d="M22 80V56h14v24" />
      <path d="M20 56h18l-3-7H23z" />
      <path d="M62 74V48h14v26" />
      <path d="M60 48h18l-3-7H63z" />
      <path d="M22 66h14M62 60h14" />
    </g>
  ),
  // Marina Bay Sands
  SG: (
    <g>
      <path d="M6 94h88" />
      <path d="M20 94V54h12v40M44 94V48h12v46M68 94V54h12v40" />
      <path d="M14 54h72v-9H14z" />
      <path d="M14 45c16-5 56-5 72 0" />
    </g>
  ),
  // Petronas Towers
  MY: (
    <g>
      <path d="M6 94h88" />
      <path d="M32 94V44h12v50M56 94V44h12v50" />
      <path d="M32 44l6-16 6 16M56 44l6-16 6 16" />
      <path d="M44 66h12" />
      <path d="M32 58h12M56 58h12" />
    </g>
  ),
  // Hanok gate
  KR: (
    <g>
      <path d="M8 94h84" />
      <path d="M26 94V66h48v28" />
      <path d="M18 66h64l-9-11H27z" />
      <path d="M22 55h56" />
      <path d="M36 94V78h10v16M54 94V78h10v16" />
    </g>
  ),

  // ── Americas & Oceania ───────────────────────────────────────────────────
  // Obelisco
  AR: (
    <g>
      <path d="M14 94h72" />
      <path d="M44 88V26h12v62" />
      <path d="M50 26V10" />
      <path d="M36 94h28" />
      <path d="M44 42h12M44 58h12" />
    </g>
  ),
  // Moai
  CL: (
    <g>
      <path d="M10 94h80" />
      <path d="M34 94V46c0-12 7-18 16-18s16 6 16 18v48" />
      <path d="M42 40h6M54 40h6" />
      <path d="M44 54h14" />
      <path d="M44 64h12" />
      <path d="M30 94V76h40v18" />
    </g>
  ),
  // Machu Picchu terraces
  PE: (
    <g>
      <path d="M2 94l30-42 12 14 10-20 16 24 10-8 20 32z" />
      <path d="M22 84h24M32 76h20" />
      <path d="M50 94v-9h12v9" />
    </g>
  ),
  // CN Tower
  CA: (
    <g>
      <path d="M8 94h84" />
      <path d="M48 94V50h4v44" />
      <path d="M40 50h20l-4-9H44z" />
      <path d="M50 41V14" />
      <path d="M45 14h10" />
      <path d="M36 94h28" />
    </g>
  ),
};

export const hasLandmark = (code) => !!LANDMARKS[String(code || '').toUpperCase()];

export default LANDMARKS;