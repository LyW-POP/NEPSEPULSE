/**
 * Built-in geometric SVG starter marks for major NEPSE banks and blue-chip companies.
 * Gives the Market Sheet recognizable visual identity out of the box without external requests.
 * Real files placed in `public/logos/SYMBOL.svg` (or `.png`) and user uploads in
 * `localStorage["nepse_custom_logos"]` automatically take priority over these starter marks.
 */

function svgDataUri(innerSvg: string, bg: string, accentBorder = 'rgba(255,255,255,0.16)'): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">` +
    `<rect width="40" height="40" rx="9" fill="${bg}"/>` +
    `<rect x="1" y="1" width="38" height="38" rx="8" fill="none" stroke="${accentBorder}" stroke-width="1"/>` +
    innerSvg +
    `</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const BUILTIN_LOGOS: Record<string, string> = {
  // Nabil Bank — iconic emerald green ribbon 'N' / leaf curve
  NABIL: svgDataUri(
    `<path d="M10 29V11h4.5l11 13V11H30v18h-4.5l-11-13v13H10z" fill="#ECFDF5"/>` +
      `<path d="M9 30.5c5.5-2.8 11.5-2.8 22 0" fill="none" stroke="#86EFAC" stroke-width="2.2" stroke-linecap="round"/>`,
    '#047857',
  ),

  // NIC Asia Bank — bold crimson shield & upward chevron
  NICA: svgDataUri(
    `<path d="M20 6l12 4.5v9.8c0 6.8-4.9 11.7-12 14.2C12.9 32 8 27.1 8 20.3v-9.8L20 6z" fill="#9F1239" stroke="#FECDD3" stroke-width="1.3"/>` +
      `<path d="M13 24l7-9 7 9" fill="none" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<circle cx="20" cy="25" r="2" fill="#FDE68A"/>`,
    '#BE123C',
  ),

  // Global IME Bank — crisp globe meridian ring in red & sky
  GBIME: svgDataUri(
    `<circle cx="20" cy="20" r="11" fill="none" stroke="#FFFFFF" stroke-width="2.1"/>` +
      `<ellipse cx="20" cy="20" rx="5.2" ry="11" fill="none" stroke="#FCA5A5" stroke-width="1.7"/>` +
      `<line x1="9" y1="20" x2="31" y2="20" stroke="#FFFFFF" stroke-width="1.7"/>` +
      `<circle cx="28.5" cy="11.5" r="3" fill="#F59E0B"/>`,
    '#B91C1C',
  ),

  // Nepal Investment Mega Bank (NIMB) — royal navy twin-peak arch & crimson dot
  NIMB: svgDataUri(
    `<path d="M9 28L16.5 13 24 28" fill="none" stroke="#F8FAFC" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>` +
      `<path d="M17.5 28l6-11 7.5 11" fill="none" stroke="#60A5FA" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>` +
      `<circle cx="20" cy="9.5" r="2.3" fill="#F43F5E"/>`,
    '#1E3A8A',
  ),

  // Kumari Bank (KBL) — deep indigo stepped temple/diamond mark
  KBL: svgDataUri(
    `<polygon points="20,7 31,20 20,33 9,20" fill="none" stroke="#FCD34D" stroke-width="2.2"/>` +
      `<polygon points="20,12 26,20 20,28 14,20" fill="#F59E0B" fill-opacity="0.9"/>` +
      `<circle cx="20" cy="20" r="2.4" fill="#1E1B4B"/>`,
    '#312E81',
  ),

  // Prabhu Bank (PRVU) — deep maroon rising sun & horizon bars
  PRVU: svgDataUri(
    `<path d="M10 24a10 10 0 0 1 20 0z" fill="#FBBF24"/>` +
      `<line x1="8" y1="27.5" x2="32" y2="27.5" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round"/>` +
      `<line x1="12" y1="31.5" x2="28" y2="31.5" stroke="#FECDD3" stroke-width="2" stroke-linecap="round"/>` +
      `<path d="M20 7v4M12 10.5l2.5 2.5M28 10.5L25.5 13" stroke="#FDE68A" stroke-width="1.8" stroke-linecap="round"/>`,
    '#881337',
  ),

  // Citizens Bank International (CZBIL) — teal citadel pillars & roof line
  CZBIL: svgDataUri(
    `<path d="M9 15l11-6 11 6" fill="none" stroke="#CCFBF1" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>` +
      `<rect x="11" y="18" width="4" height="10" rx="1" fill="#5EEAD4"/>` +
      `<rect x="18" y="18" width="4" height="10" rx="1" fill="#FFFFFF"/>` +
      `<rect x="25" y="18" width="4" height="10" rx="1" fill="#5EEAD4"/>` +
      `<rect x="9" y="30" width="22" height="2.4" rx="1" fill="#FDE68A"/>`,
    '#0F766E',
  ),

  // Nepal Bank Limited (NBL) — heritage maroon & gold classic coin/columns
  NBL: svgDataUri(
    `<circle cx="20" cy="20" r="12" fill="none" stroke="#FBBF24" stroke-width="2.1"/>` +
      `<path d="M12 15h16M11 26h18" stroke="#FEF3C7" stroke-width="2" stroke-linecap="round"/>` +
      `<rect x="13.5" y="17" width="2.8" height="7" rx="0.8" fill="#FDE68A"/>` +
      `<rect x="18.6" y="17" width="2.8" height="7" rx="0.8" fill="#FFFFFF"/>` +
      `<rect x="23.7" y="17" width="2.8" height="7" rx="0.8" fill="#FDE68A"/>`,
    '#7F1D1D',
  ),

  // Agriculture Development Bank (ADBL) — lush forest green sprout & golden arc
  ADBL: svgDataUri(
    `<path d="M20 31V17" stroke="#ECFCCB" stroke-width="2.4" stroke-linecap="round"/>` +
      `<path d="M20 21c0-6-4.5-10-10-10 0 6 4.5 10 10 10z" fill="#A3E635"/>` +
      `<path d="M20 21c0-6 4.5-10 10-10 0 6-4.5 10-10 10z" fill="#ECFCCB"/>` +
      `<path d="M11 31h18" stroke="#FCD34D" stroke-width="2.2" stroke-linecap="round"/>`,
    '#166534',
  ),

  // Sahas Urja (SAHAS) — hydropower emerald wave & bright energy bolt
  SAHAS: svgDataUri(
    `<polygon points="22,7 12,22 20,22 18,33 28,18 20,18" fill="#FDE047"/>` +
      `<path d="M7 29c3.5-2.5 7 2.5 10.5 0s7 2.5 10.5 0 4.5-1.5 5-.5" fill="none" stroke="#67E8F9" stroke-width="2" stroke-linecap="round"/>`,
    '#0E7490',
  ),

  // Upper Tamakoshi Hydropower (UPPER) — alpine peak & twin hydro wave arcs
  UPPER: svgDataUri(
    `<path d="M8 25l8-13 5 7 4-5 7 11z" fill="#E0F2FE"/>` +
      `<path d="M7 29.5c3.5-2 7 2 10.5 0s7 2 10.5 0c2-.9 3.5-.5 5 0" fill="none" stroke="#38BDF8" stroke-width="2.3" stroke-linecap="round"/>` +
      `<path d="M9 33c3-1.4 6 1.4 9 0s6 1.4 9 0" fill="none" stroke="#7DD3FC" stroke-width="1.6" stroke-linecap="round"/>`,
    '#0369A1',
  ),

  // Shivam Cement (SHIVM) — structural slate hexagon & safety orange cube core
  SHIVM: svgDataUri(
    `<polygon points="20,7 31,13.5 31,26.5 20,33 9,26.5 9,13.5" fill="none" stroke="#F8FAFC" stroke-width="2.1" stroke-linejoin="round"/>` +
      `<polygon points="20,12 26.5,16 26.5,24 20,28 13.5,24 13.5,16" fill="#F97316"/>` +
      `<path d="M20 12v16M13.5 16l6.5 4 6.5-4" fill="none" stroke="#1E293B" stroke-width="1.3" stroke-opacity="0.5"/>`,
    '#334155',
  ),

  // Himalayan Distillery (HDL) — amber & obsidian mountain peak crest
  HDL: svgDataUri(
    `<polygon points="20,8 30,20 20,32 10,20" fill="none" stroke="#FCD34D" stroke-width="2"/>` +
      `<path d="M13.5 23l6.5-9.5 6.5 9.5z" fill="#F59E0B"/>` +
      `<line x1="12" y1="26.5" x2="28" y2="26.5" stroke="#FEF3C7" stroke-width="1.6" stroke-linecap="round"/>`,
    '#78350F',
  ),
};

export function getBuiltinLogo(symbol: string): string | null {
  const sym = symbol.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return BUILTIN_LOGOS[sym] ?? null;
}

export const BUILTIN_LOGO_SYMBOLS = Object.keys(BUILTIN_LOGOS);
export const BUILTIN_LOGO_COUNT = BUILTIN_LOGO_SYMBOLS.length;
