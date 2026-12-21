import React from 'react';

// Stamp art library — hand-drawn landmark silhouettes, authored as plain SVG
// inside a 100×100 box (ground line near y=94). The postmark frame reuses this
// art, so adding a country is one entry here and nothing else.
//
// An entry is either one drawing (the country's usual monument) or a list of
// variants — Italy and France offer several, and the stamp picks one from its
// own seed, so different trips to the same country get different art.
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
  // France — Eiffel Tower, Mont Saint-Michel, Arc de Triomphe, lavender country
  FR: [
    (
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
    (
      <g>
        <path d="M10 94h80" />
        <path d="M24 92c2-14 8-24 16-30h20c8 6 14 16 16 30" />
        <path d="M40 62V50h20v12" />
        <path d="M50 50V30" />
        <path d="M45 30h10M50 30v-6" />
        <path d="M42 62v-6M58 62v-6" />
        <path d="M14 94q10-4 20 0t20 0 20 0" />
      </g>
    ),
    (
      <g>
        <path d="M10 94h80" />
        <path d="M28 94V44h44v50" />
        <path d="M40 94V66a10 10 0 0120 0v28" />
        <path d="M24 44h52" />
        <path d="M24 52h52" />
        <path d="M32 60h5M63 60h5" />
      </g>
    ),
    (
      <g>
        <path d="M6 94h88" />
        <path d="M8 82q42-10 84 0" />
        <path d="M8 88q42-8 84 0" />
        <path d="M18 82v-5M30 80v-5M42 79v-5M54 79v-5M66 80v-5M78 82v-5" />
        <path d="M28 66V50h14v16" />
        <path d="M26 50l9-8 9 8" />
        <path d="M74 66c-4-6-4-14 0-22 4 8 4 16 0 22z" style={solid} />
      </g>
    ),
  ],
  // Italy — Colosseum, Venice, Florence's dome, the tower of Pisa
  IT: [
    (
      <g>
        <path d="M10 94V56a40 28 0 0 1 80 0v38" />
        <path d="M8 72h84" />
        <path d="M16 94V82a4 4 0 0 1 8 0v12M32 94V82a4 4 0 0 1 8 0v12M48 94V82a4 4 0 0 1 8 0v12M64 94V82a4 4 0 0 1 8 0v12M80 94V82a4 4 0 0 1 8 0v12" />
        <path d="M24 72V64a3.5 3.5 0 0 1 7 0v8M38 72V64a3.5 3.5 0 0 1 7 0v8M52 72V64a3.5 3.5 0 0 1 7 0v8M66 72V64a3.5 3.5 0 0 1 7 0v8" />
      </g>
    ),
    (
      <g>
        <path d="M10 94h80" />
        <path d="M16 86V70h22v16" />
        <path d="M20 86v-6a3 3 0 016 0v6M30 86v-6a3 3 0 016 0v6" />
        <path d="M40 86V38h20v48" />
        <path d="M36 38h28" />
        <path d="M50 30l8 8H42z" style={solid} />
        <path d="M50 30V22" />
        <path d="M20 86h60" />
        <path d="M26 90h24l-4 4H30z" style={solid} />
        <path d="M14 94q10-4 20 0t20 0 20 0" />
      </g>
    ),
    (
      <g>
        <path d="M10 94h80" />
        <path d="M34 94V64h32v30" />
        <path d="M36 64c0-10 6-16 14-16s14 6 14 16" />
        <path d="M50 48V40M46 40h8" />
        <path d="M46 64a4 4 0 018 0" />
        <path d="M70 94V56h10v38" />
        <path d="M70 56h10M74 56v-6" />
      </g>
    ),
    (
      <g>
        <path d="M10 94h80" />
        <path d="M40 90L58 32h14L62 90z" />
        <path d="M43 80h21M46 70h19M49 60h18M52 50h16M56 40h15" />
        <path d="M58 32h14" />
        <path d="M34 94h24" />
      </g>
    ),
  ],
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

  // ── Europe ────────────────────────────────────────────────────────────────
  // St. Stephen's spire over the Alps
  AT: (
    <g>
      <path d="M6 94l18-26 12 14 10-10 10 12 12-8 16 18" />
      <path d="M14 94h72" />
      <path d="M32 94V62h36v32" />
      <path d="M28 62l22-18 22 18" />
      <path d="M50 44V24" />
      <path d="M46 24h8l-4-8z" style={solid} />
      <path d="M44 94V78h12v16" />
    </g>
  ),
  // Atomium
  BE: (
    <g>
      <path d="M14 94h72" />
      <circle cx="50" cy="28" r="7" />
      <circle cx="27" cy="48" r="6" />
      <circle cx="73" cy="48" r="6" />
      <circle cx="38" cy="72" r="6" />
      <circle cx="62" cy="72" r="6" />
      <path d="M45 33l-13 10M55 33l13 10M50 35v30M33 53l4 13M67 53l-4 13M44 74h12" />
      <path d="M40 94V82h20v12" />
    </g>
  ),
  // Nyhavn gables
  DK: (
    <g>
      <path d="M12 94h76" />
      <path d="M24 94V62h18v32" />
      <path d="M22 62l11-10 11 10" />
      <path d="M46 94V56h16v38" />
      <path d="M44 56l10-10 10 10" />
      <path d="M66 94V64h14v30" />
      <path d="M64 64l9-9 9 9" />
      <path d="M16 88h18l-3 6H19z" style={solid} />
    </g>
  ),
  // Stockholm City Hall, three crowns
  SE: (
    <g>
      <path d="M14 94h72" />
      <path d="M38 94V46h24v48" />
      <path d="M34 46h32" />
      <path d="M50 46V32" />
      <path d="M40 32l4-9 4 9M47 32l4-9 4 9M54 32l4-9 4 9" />
      <path d="M44 94V74h12v20" />
    </g>
  ),
  // Helsinki Cathedral dome
  FI: (
    <g>
      <path d="M12 94h76" />
      <path d="M32 94V64h36v30" />
      <path d="M28 64h44" />
      <path d="M50 64V46" />
      <path d="M42 46c0-6 3-10 8-10s8 4 8 10z" />
      <path d="M50 36v-8M46 28h8" />
      <path d="M26 94V72h6v22M68 94V72h6v22" />
      <path d="M44 94V78h12v16" />
    </g>
  ),
  // Kraków: St. Mary's twin towers
  PL: (
    <g>
      <path d="M14 94h72" />
      <path d="M30 94V58h18v36" />
      <path d="M24 58l15-14 15 14" />
      <path d="M38 44V24" />
      <path d="M34 24h8l-4-8z" style={solid} />
      <path d="M56 94V62h16v32" />
      <path d="M52 62l12-12 12 12" />
      <path d="M64 50V36" />
      <path d="M34 94V76h10v18" />
    </g>
  ),
  // Hungarian Parliament dome
  HU: (
    <g>
      <path d="M12 94h76" />
      <path d="M28 94V74h44v20" />
      <path d="M50 74V56" />
      <path d="M40 56c0-8 4-12 10-12s10 4 10 12z" />
      <path d="M50 44V36" />
      <path d="M22 94V78h6v16M72 94V78h6v16" />
      <path d="M34 94v-8a4 4 0 018 0v8M46 94v-8a4 4 0 018 0v8M58 94v-8a4 4 0 018 0v8" />
    </g>
  ),
  // Bran Castle
  RO: (
    <g>
      <path d="M14 94h72" />
      <path d="M30 94V64h40v30" />
      <path d="M26 64l9-10 9 10" />
      <path d="M56 64l9-10 9 10" />
      <path d="M26 64V44h4v20M70 64V40h4v24" />
      <path d="M40 94V80h20v14" />
      <path d="M44 80a6 6 0 0112 0" />
    </g>
  ),
  // St. Basil's onion domes
  RU: (
    <g>
      <path d="M12 94h76" />
      <path d="M40 94V62h20v32" />
      <path d="M50 62V54" />
      <path d="M43 54c0-7 3-9 7-15 4 6 7 8 7 15a7 7 0 01-14 0z" style={solid} />
      <path d="M26 94V70h12v24" />
      <path d="M30 70c0-5 2-7 4-11 2 4 4 6 4 11z" style={solid} />
      <path d="M62 94V70h12v24" />
      <path d="M66 70c0-5 2-7 4-11 2 4 4 6 4 11z" style={solid} />
      <path d="M46 94V80h8v14" />
    </g>
  ),
  // Sunflower
  UA: (
    <g>
      <path d="M12 94h76" />
      <path d="M50 94V56" />
      <path d="M50 78c-8-2-14-8-16-14 8 0 14 4 16 10" />
      <path d="M50 70c8-2 14-8 16-14-8 0-14 4-16 10" />
      <circle cx="50" cy="40" r="7" style={solid} />
      <path d="M50 33v-9M50 47v9M43 40h-9M57 40h9M45 35l-6-6M55 35l6-6M45 45l-6 6M55 45l6 6" />
    </g>
  ),
  // Lake Bled island church
  SI: (
    <g>
      <path d="M10 94h80" />
      <path d="M6 94l20-34 14 34" />
      <path d="M22 60V48h10v12" />
      <path d="M26 48V40h4v8" />
      <path d="M36 94c4-10 12-14 20-12 8 2 12 8 12 12" />
      <path d="M44 84V70h10v14" />
      <path d="M44 70l5-7 5 7" />
      <path d="M72 94V82h4v12" />
    </g>
  ),
  // Bratislava Castle
  SK: (
    <g>
      <path d="M12 94h76" />
      <path d="M26 94V60h48v34" />
      <path d="M22 60V44h10v16M40 60V44h8v16M56 60V44h8v16M72 60V44h10v16" />
      <path d="M44 94V78h12v16" />
    </g>
  ),
  // Gediminas Tower
  LT: (
    <g>
      <path d="M10 94h80" />
      <path d="M16 94c6-16 18-26 34-26s28 10 34 26" />
      <path d="M40 68V40h20v28" />
      <path d="M36 40h28" />
      <path d="M50 40V28" />
      <path d="M50 28h11v7H50z" style={solid} />
      <path d="M44 68V54h12v14" />
    </g>
  ),
  // Riga, St. Peter's rooster
  LV: (
    <g>
      <path d="M12 94h76" />
      <path d="M40 94V48h20v46" />
      <path d="M36 48h28" />
      <path d="M50 48V32" />
      <path d="M50 32l7 4-7 4" style={solid} />
      <path d="M44 94V72h12v22" />
    </g>
  ),
  // Tallinn, Langer Hermann
  EE: (
    <g>
      <path d="M10 94h80" />
      <path d="M38 94V58h24v36" />
      <path d="M34 58h32" />
      <path d="M50 58V36" />
      <path d="M50 36l5 9-5 6-5-6z" style={solid} />
      <path d="M14 94V78h8v16M26 94V72h6v22M68 94V72h6v22M80 94V80h8v14" />
    </g>
  ),
  // Pont Adolphe
  LU: (
    <g>
      <path d="M10 94h80" />
      <path d="M12 68h76" />
      <path d="M20 68q14 16 28 0M52 68q14 16 28 0" />
      <path d="M20 68V94M48 68V94M52 68V94M80 68V94" />
      <path d="M14 68V58M86 68V58" />
    </g>
  ),
  // Mosta dome
  MT: (
    <g>
      <path d="M10 94h80" />
      <path d="M32 94V66h36v28" />
      <path d="M30 66h40" />
      <path d="M38 66a12 12 0 0124 0" />
      <path d="M50 54v-8M46 46h8" />
      <path d="M44 94V80h12v14" />
      <path d="M18 94V74h8v20M74 94V74h8v20" />
    </g>
  ),
  // Kourion temple
  CY: (
    <g>
      <path d="M12 94h76" />
      <path d="M26 94v-8h48v8" />
      <path d="M30 86V58M42 86V58M58 86V58M70 86V58" />
      <path d="M24 58h52" />
      <path d="M28 58l22-14 22 14" />
    </g>
  ),

  // ── Americas ──────────────────────────────────────────────────────────────
  // Cartagena clock tower and palm
  CO: (
    <g>
      <path d="M10 94h80" />
      <path d="M28 94V58h30v36" />
      <path d="M24 58h38" />
      <path d="M34 58a9 9 0 0118 0" />
      <path d="M43 58V50M39 50h8" />
      <path d="M70 94V68" />
      <path d="M70 68c-8-4-14-2-16 4M70 68c8-4 14-2 16 4M70 68c-4-8-10-10-14-8M70 68c4-8 10-10 14-8" />
    </g>
  ),
  // Palacio Salvo
  UY: (
    <g>
      <path d="M10 94h80" />
      <path d="M36 94V42h28v52" />
      <path d="M42 42V32h16v10" />
      <path d="M46 32V24h8v8" />
      <path d="M50 24v-8" />
      <path d="M40 94V72h6v22M54 94V72h6v22" />
    </g>
  ),
  // Galápagos tortoise
  EC: (
    <g>
      <path d="M12 94h76" />
      <path d="M22 86c0-16 12-28 26-28s26 12 26 28z" />
      <path d="M24 86h48" />
      <path d="M74 86c6 0 10-4 10-10 0-4-4-7-8-7" />
      <path d="M28 86v8M40 86v8M56 86v8M68 86v8" />
      <path d="M34 74l6-6M46 68l4-6M58 70l6-4" />
    </g>
  ),
  // Arenal volcano and palm
  CR: (
    <g>
      <path d="M10 94h80" />
      <path d="M16 94l18-32 6 8 6-8 18 32" />
      <path d="M40 62c4-3 8-3 12 0" />
      <path d="M74 94V70" />
      <path d="M74 70c-7-3-12-1-14 4M74 70c7-3 12-1 14 4M74 70c-4-7-9-9-13-7" />
    </g>
  ),
  // Capitolio dome
  CU: (
    <g>
      <path d="M10 94h80" />
      <path d="M28 94V72h44v22" />
      <path d="M32 72h36" />
      <path d="M38 72a12 12 0 0124 0" />
      <path d="M50 60v-8M46 52h8" />
      <path d="M30 94V82h6v12M44 94V82h6v12M58 94V82h6v12" />
    </g>
  ),
  // Palm on the beach
  DO: (
    <g>
      <path d="M10 94h80" />
      <path d="M52 94V60c0-6-4-10-10-12" />
      <path d="M42 48c-10-4-18 0-22 8M42 48c-2-10 4-16 12-18M42 48c10-6 18-2 22 4M42 48c-8 2-12 8-12 14" />
      <path d="M16 88q10-4 20 0t20 0" />
    </g>
  ),
  // Dunn's River Falls
  JM: (
    <g>
      <path d="M10 94h80" />
      <path d="M26 94V26h34v68" />
      <path d="M26 26h34" />
      <path d="M44 26v64" />
      <path d="M36 34h10M36 46h10M36 58h10M36 70h10" />
      <path d="M18 94c8-6 20-6 28 0" />
      <path d="M68 94V66h8v28" />
    </g>
  ),
  // Bridge of the Americas and a ship
  PA: (
    <g>
      <path d="M10 94h80" />
      <path d="M8 60h84" />
      <path d="M8 60q21-18 42 0M50 60q21-18 42 0" />
      <path d="M20 60V94M50 60V94M80 60V94" />
      <path d="M34 88h30l-4 6H38z" style={solid} />
      <path d="M42 88V80h14v8" />
    </g>
  ),
  // El Morro
  PR: (
    <g>
      <path d="M10 94h80" />
      <path d="M24 94V64h52v30" />
      <path d="M20 64V54h8v10M36 64V54h8v10M52 64V54h8v10M68 64V54h8v10" />
      <path d="M40 94V82h12v12" />
      <path d="M74 94V74h10v10" />
      <path d="M14 90q10-4 20 0" />
    </g>
  ),
  // Tikal
  GT: (
    <g>
      <path d="M10 94h80" />
      <path d="M34 94V60h32v34" />
      <path d="M38 60V50h24v10" />
      <path d="M42 50V42h16v8" />
      <path d="M46 42V34h8v8" />
      <path d="M48 34v-6h4v6" />
      <path d="M44 94V74h12v20" />
      <path d="M14 94l10-14 8 14M70 94l6-12 10 12" />
    </g>
  ),
  // Angel Falls
  VE: (
    <g>
      <path d="M10 94h80" />
      <path d="M18 94V22h44v72" />
      <path d="M18 22h44" />
      <path d="M58 24v62" />
      <path d="M52 42c-3 18-3 30-3 44" />
      <path d="M44 88c8-4 16-4 24 0" />
    </g>
  ),
  // Salar de Uyuni
  BO: (
    <g>
      <path d="M10 94h80" />
      <path d="M10 88q40-6 80 0" />
      <path d="M34 88V56M34 62l-6-6M34 66l7-6M34 56l-4-6M34 56l5-4" />
      <path d="M62 88V64M62 70l-6-6M62 74l6-6" />
      <path d="M16 80q34-4 68 0" />
    </g>
  ),

  // ── Asia & Middle East ────────────────────────────────────────────────────
  // Banaue rice terraces
  PH: (
    <g>
      <path d="M10 94h80" />
      <path d="M10 88q40-12 80 0M14 78q36-12 72 0M18 68q32-10 64 0M24 58q26-8 52 0" />
      <path d="M34 58V38M44 58V30M56 58V34" />
      <path d="M34 38l-5-7M34 38l5-7M44 30l-6-8M44 30l6-8M56 34l-5-7M56 34l5-7" />
    </g>
  ),
  // Taipei 101
  TW: (
    <g>
      <path d="M10 94h80" />
      <path d="M42 94V36h16v58" />
      <path d="M38 46h24M38 58h24M38 70h24M38 82h24" />
      <path d="M50 36V24" />
      <path d="M45 24h10" />
      <path d="M36 94V86h28v8" />
    </g>
  ),
  // Himalaya and stupa
  NP: (
    <g>
      <path d="M6 94h88" />
      <path d="M12 94l26-48 10 16 8-12 26 44" />
      <path d="M34 54l4-4 4 4" />
      <path d="M48 94V80h18v14" />
      <path d="M48 80a9 9 0 0118 0" />
      <path d="M57 71v-8M52 63h10" />
    </g>
  ),
  // Sigiriya rock
  LK: (
    <g>
      <path d="M10 94h80" />
      <path d="M20 94l10-50h40l10 50" />
      <path d="M30 44h40" />
      <path d="M38 44V34h24v10" />
      <path d="M42 34V28h16v6" />
      <path d="M36 94l6-22h16l6 22" />
    </g>
  ),
  // Angkor Wat
  KH: (
    <g>
      <path d="M10 94h80" />
      <path d="M20 94V74h60v20" />
      <path d="M20 74h60" />
      <path d="M32 74V58M50 74V48M68 74V58" />
      <path d="M28 58l4-9 4 9M46 48l4-11 4 11M64 58l4-9 4 9" />
      <path d="M44 94V84h12v10" />
    </g>
  ),
  // Overwater bungalow
  MV: (
    <g>
      <path d="M10 94h80" />
      <path d="M24 80h52l-7 8H31z" style={solid} />
      <path d="M32 80V68h36v12" />
      <path d="M32 88v6M64 88v6M44 80v-8M52 80v-8" />
      <path d="M14 94q10-4 20 0t20 0 20 0" />
    </g>
  ),
  // Kingdom Centre arch
  SA: (
    <g>
      <path d="M10 94h80" />
      <path d="M34 94V40c0-10 7-18 16-18s16 8 16 18v54" />
      <path d="M44 94V46c0-5 3-8 6-8s6 3 6 8v48" />
      <path d="M40 56h20" />
    </g>
  ),
  // Museum of Islamic Art
  QA: (
    <g>
      <path d="M10 94h80" />
      <path d="M32 94V52h36v42" />
      <path d="M30 52h40" />
      <path d="M50 52V38" />
      <path d="M50 38a6 6 0 016 6H44a6 6 0 016-6z" style={solid} />
      <path d="M22 94V74h8v20M70 94V74h8v20" />
      <path d="M44 94V80h12v14" />
    </g>
  ),
  // Pigeon Rocks arch
  LB: (
    <g>
      <path d="M10 94h80" />
      <path d="M26 94V46c0-10 10-16 20-16s20 6 20 16v48" />
      <path d="M40 94V56a8 8 0 0116 0v38" />
      <path d="M14 90q10-4 20 0t20 0 20 0" />
    </g>
  ),
  // Flame Towers
  AZ: (
    <g>
      <path d="M10 94h80" />
      <path d="M24 94V56c0-6 4-10 7-14 3 4 7 8 7 14v38" />
      <path d="M46 94V46c0-8 4-12 7-17 3 5 7 9 7 17v48" />
      <path d="M68 94V58c0-6 3-10 6-13 3 3 6 7 6 13v36" />
    </g>
  ),
  // Gergeti Trinity Church
  GE: (
    <g>
      <path d="M6 94h88" />
      <path d="M8 94l22-42 12 14 10-10 24 38" />
      <path d="M42 78c6-10 22-10 28 0" />
      <path d="M50 72V58h14v14" />
      <path d="M48 58l9-9 9 9" />
      <path d="M55 58V50M52 50h6" />
    </g>
  ),
  // Registan madrasa
  UZ: (
    <g>
      <path d="M10 94h80" />
      <path d="M24 94V60h52v34" />
      <path d="M24 60h52" />
      <path d="M30 60a6 6 0 0112 0M58 60a6 6 0 0112 0" />
      <path d="M36 54v-4M64 54v-4" />
      <path d="M40 94V74a8 8 0 0116 0v20" />
    </g>
  ),

  // ── Africa ────────────────────────────────────────────────────────────────
  // Baobab
  SN: (
    <g>
      <path d="M12 94h76" />
      <path d="M40 94c0-18 2-30 8-40 6 10 8 22 8 40" />
      <path d="M48 54c-14 0-24-4-26-10 6-6 16-9 26-9s20 3 26 9c-2 6-12 10-26 10z" style={solid} />
    </g>
  ),
  // Axum stelae
  ET: (
    <g>
      <path d="M10 94h80" />
      <path d="M42 94V26h16v68" />
      <path d="M46 26V18h8v8" />
      <path d="M46 36h8M46 48h8M46 60h8M46 72h8" />
      <path d="M24 94V60h10v34M68 94V66h8v28" />
    </g>
  ),
  // Mountain gorilla
  UG: (
    <g>
      <path d="M12 94h76" />
      <circle cx="50" cy="50" r="17" />
      <path d="M35 42c-3-6 0-11 6-11M65 42c3-6 0-11-6-11" />
      <path d="M43 48h5M52 48h5" />
      <path d="M45 58c3 2 7 2 10 0" />
      <path d="M36 70c2 12 6 18 14 24M64 70c-2 12-6 18-14 24" />
    </g>
  ),
  // Sossusvlei dunes and dead tree
  NA: (
    <g>
      <path d="M10 94h80" />
      <path d="M8 94c16-26 44-34 84-28" />
      <path d="M8 94c22-16 50-22 84-18" />
      <path d="M66 84V60M66 66l-8-8M66 68l9-7M66 60l-4-8M66 60l7-6" />
    </g>
  ),
  // Okavango acacia
  BW: (
    <g>
      <path d="M10 94h80" />
      <path d="M40 94V60M40 66l-8-8M40 68l9-7M40 60l-4-8M40 60l6-6" />
      <path d="M38 56c-14 0-24-4-26-10 6-6 16-9 28-9s22 3 28 9c-2 6-12 10-26 10z" style={solid} />
      <path d="M14 88q10-4 20 0t20 0" />
    </g>
  ),
  // Victoria Falls
  ZW: (
    <g>
      <path d="M10 94h80" />
      <path d="M14 94V56h22v38" />
      <path d="M64 94V56h22v38" />
      <path d="M36 56h28" />
      <path d="M38 56v38M46 56v38M54 56v38M62 56v38" />
      <path d="M26 88q24-6 48 0" />
    </g>
  ),
  // Le Morne Brabant
  MU: (
    <g>
      <path d="M10 94h80" />
      <path d="M16 94l22-36 8 12 6-8 16 32" />
      <path d="M74 94V68" />
      <path d="M74 68c-7-3-12-1-14 4M74 68c7-3 12-1 14 4M74 68c-4-7-9-9-13-7" />
    </g>
  ),
  // Granite boulders and palm
  SC: (
    <g>
      <path d="M10 94h80" />
      <path d="M22 94c0-12 8-20 20-20s18 8 18 20z" />
      <path d="M50 94c0-8 6-14 14-14s12 6 12 14z" />
      <path d="M74 68c-7-3-12-1-14 4M74 68c7-3 12-1 14 4M74 68c-4-7-9-9-13-7" />
      <path d="M74 68v26" />
    </g>
  ),
  // Avenue of the baobabs
  MG: (
    <g>
      <path d="M10 94h80" />
      <path d="M30 94c0-16 1-26 6-34 5 8 6 18 6 34" />
      <path d="M36 58c-10 0-17-3-19-8 5-5 12-7 19-7s14 2 19 7c-2 5-9 8-19 8z" style={solid} />
      <path d="M62 94c0-16 1-26 6-34 5 8 6 18 6 34" />
      <path d="M68 58c-10 0-17-3-19-8 5-5 12-7 19-7s14 2 19 7c-2 5-9 8-19 8z" style={solid} />
    </g>
  ),
  // Sidi Bou Said
  TN: (
    <g>
      <path d="M10 94h80" />
      <path d="M26 94V64h20v30" />
      <path d="M22 64h28" />
      <path d="M36 64a6 6 0 0112 0" />
      <path d="M54 94V58h24v36" />
      <path d="M50 58h32" />
      <path d="M58 58a8 8 0 0116 0" />
      <path d="M66 50v-6" />
      <path d="M60 94V80h12v14" />
    </g>
  ),
  // Zuma Rock
  NG: (
    <g>
      <path d="M10 94h80" />
      <path d="M26 94c0-30 10-48 26-48s24 18 24 48z" />
      <path d="M40 94c0-22 4-32 12-34" />
      <path d="M16 94l10-12 8 12" />
    </g>
  ),
  // Black Star Gate
  GH: (
    <g>
      <path d="M10 94h80" />
      <path d="M26 94V52h48v42" />
      <path d="M40 94V64a10 10 0 0120 0v30" />
      <path d="M50 46l3 6 6 1-4 5 1 6-6-3-6 3 1-6-4-5 6-1z" style={solid} />
    </g>
  ),

  // ── Oceania ───────────────────────────────────────────────────────────────
  // Mitre Peak
  NZ: (
    <g>
      <path d="M6 94h88" />
      <path d="M14 94l26-54 8 16 6-8 26 46" />
      <path d="M40 40l4-6 4 6" />
      <path d="M60 94q12-8 26-4" />
      <path d="M14 88q10-4 20 0" />
    </g>
  ),
  // Island palm
  FJ: (
    <g>
      <path d="M10 94h80" />
      <path d="M26 88c8-12 24-12 32 0z" style={solid} />
      <path d="M56 88V58" />
      <path d="M56 58c-8-4-14-2-16 4M56 58c8-4 14-2 16 4M56 58c-4-8-10-10-14-8M56 58c4-8 10-10 14-8" />
      <path d="M14 94q10-4 20 0t20 0 20 0" />
    </g>
  ),
  // Bora Bora
  PF: (
    <g>
      <path d="M6 94h88" />
      <path d="M12 94l18-34 6 10 5-6 17 30" />
      <path d="M62 88h26l-5 6H67z" style={solid} />
      <path d="M68 88V80h16v8" />
      <path d="M14 94q10-4 20 0t20 0" />
    </g>
  ),
};

export const hasLandmark = (code) => !!LANDMARKS[String(code || '').toUpperCase()];

export default LANDMARKS;