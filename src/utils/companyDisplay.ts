/**
 * Short display name overrides for major NEPSE banks, hydropower, insurance,
 * manufacturing, microfinance, and investment tickers.
 */
export const SHORT_NAME_OVERRIDES: Record<string, string> = {
  // Commercial Banks
  NABIL: 'Nabil Bank',
  NICA: 'NIC Asia',
  ADBL: 'Agriculture Bank',
  GBIME: 'Global IME',
  NBL: 'Nepal Bank',
  SCB: 'Standard Chartered',
  EBL: 'Everest Bank',
  SANIMA: 'Sanima Bank',
  SBI: 'Nepal SBI',
  HBL: 'Himalayan Bank',
  KBL: 'Kumari Bank',
  MBL: 'Machhapuchchhre Bank',
  PCBL: 'Prime Commercial',
  CZBIL: 'Citizens Bank',
  SBL: 'Siddhartha Bank',
  NIMB: 'Nepal Investment Mega',
  PRVU: 'Prabhu Bank',
  LSL: 'Laxmi Sunrise',
  NMB: 'NMB Bank',
  // Development Banks
  MNBBL: 'Muktinath Bikas',
  GBBL: 'Garima Bikas',
  JBBL: 'Jyoti Bikas',
  KSBBL: 'Kamana Sewa',
  SHINE: 'Shine Resunga',
  SADBL: 'Shangrila Bikas',
  LBBL: 'Lumbini Bikas',
  MLBL: 'Mahalaxmi Bikas',
  EDBL: 'Excel Bikas',
  // Finance
  MFIL: 'Manjushree Finance',
  ICFC: 'ICFC Finance',
  GFCL: 'Goodwill Finance',
  GMFIL: 'Guheshwori Finance',
  CFCL: 'Central Finance',
  GUFL: 'Gurkhas Finance',
  // Hydropower
  UPPER: 'Upper Tamakoshi',
  CHCL: 'Chilime Hydro',
  API: 'Api Power',
  SHPC: 'Sanima Mai',
  BPCL: 'Butwal Power',
  NHPC: 'National Hydro',
  AKPL: 'Arun Kabeli',
  AHPC: 'Arun Valley',
  SAHAS: 'Sahas Urja',
  RADHI: 'Radhi Bidyut',
  SJCL: 'Sanjen Jalavidhyut',
  RHPL: 'Rasuwa Gadhi',
  // Manufacturing & Telecom
  SHIVM: 'Shivam Cement',
  HDL: 'Himalayan Distillery',
  UNL: 'Unilever Nepal',
  GCIL: 'Ghorahi Cement',
  SARBTM: 'Sarbottam Cement',
  SONA: 'Sonapur Minerals',
  BNT: 'Bottlers Nepal (Terai)',
  BNL: 'Bottlers Nepal (Balaju)',
  NTC: 'Nepal Telecom',
  // Insurance
  NLIC: 'Nepal Life',
  LICN: 'LIC Nepal',
  NLICL: 'National Life',
  ALICL: 'Asian Life',
  SJLIC: 'SuryaJyoti Life',
  CLI: 'Citizen Life',
  ILI: 'IME Life',
  PMLI: 'Prabhu Mahalaxmi',
  RNLI: 'Reliable Life',
  SNLI: 'Sun Nepal Life',
  SICL: 'Shikhar Insurance',
  NIL: 'Neco Insurance',
  IGI: 'IGI Prudential',
  NLG: 'NLG Insurance',
  PRIN: 'Prabhu Insurance',
  RBCL: 'Rastriya Beema',
  // Microfinance
  CBBL: 'Chhimek Laghubitta',
  SWBBL: 'Swabalamban',
  NUBL: 'Nirdhan Utthan',
  DDBL: 'Deprosc Laghubitta',
  SKBBL: 'Sana Kisan',
  FOWAD: 'Forward Microfinance',
  RSDC: 'RSDC Laghubitta',
  FMDBL: 'First Microfinance',
  ACLBSL: 'Aarambha Chautari',
  // Hotels & Investment
  SHL: 'Soaltee Hotel',
  OHL: 'Oriental Hotels',
  TRH: 'Taragaon Regency',
  CGH: 'Chandragiri Hills',
  CIT: 'Citizen Investment',
  HIDCL: 'HIDCL',
  NIFRA: 'NIFRA',
  NRN: 'NRN Infra',
  CHDC: 'CEDB Holdings',
  STC: 'Salt Trading',
  BBC: 'Bishal Bazar',
};

const TRAILING_SUFFIX_PATTERNS: RegExp[] = [
  /\s+laghubitta\s+bittiya\s+sanstha\s+(limited|ltd\.?)$/i,
  /\s+bittiya\s+sanstha\s+(limited|ltd\.?)$/i,
  /\s+microfinance\s+bittiya\s+sanstha\s+(limited|ltd\.?)$/i,
  /\s+development\s+bank\s+(limited|ltd\.?)$/i,
  /\s+finance\s+company\s+(limited|ltd\.?)$/i,
  /\s+hydropower\s+company\s+(limited|ltd\.?)$/i,
  /\s+power\s+company\s+(limited|ltd\.?)$/i,
  /\s+company\s+(limited|ltd\.?)$/i,
  /\s+pvt\.?\s*ltd\.?$/i,
  /\s+private\s+limited$/i,
  /\s+limited$/i,
  /\s+ltd\.?$/i,
];

/**
 * Returns a clean, compact display name for a NEPSE ticker.
 * Uses SHORT_NAME_OVERRIDES for major stocks and strips verbose corporate suffixes elsewhere.
 */
export function getShortCompanyName(symbol: string, fullName?: string): string {
  const cleanSym = symbol.trim().toUpperCase();
  const override = SHORT_NAME_OVERRIDES[cleanSym];
  if (override) return override;

  const raw = (fullName ?? '').trim();
  if (!raw || raw.toUpperCase() === cleanSym) return cleanSym;

  let short = raw;
  for (const rx of TRAILING_SUFFIX_PATTERNS) {
    const next = short.replace(rx, '').trim();
    if (next && next !== short) {
      short = next;
      break;
    }
  }
  // Second pass to clean any leftover trailing "Limited" / "Ltd."
  short = short.replace(/\s+(limited|ltd\.?)$/i, '').replace(/[,\s]+$/, '').trim();
  return short || raw;
}

/**
 * Crisp 2–3 letter monogram derived from the uppercase ticker symbol.
 */
export function getMonogramText(symbol: string): string {
  const clean = symbol.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!clean) return '?';
  if (clean.length <= 3) return clean;
  return clean.slice(0, 2);
}

export interface SectorBadgePalette {
  bg: string;
  text: string;
  border: string;
}

/**
 * Consistent sector-based dark-slate monogram palette for zero broken images.
 */
export function getSectorBadgePalette(sector?: string): SectorBadgePalette {
  const s = (sector ?? '').toLowerCase();
  if (s.includes('commercial')) {
    return { bg: 'bg-[#10B981]/16', text: 'text-[#34D399]', border: 'border-[#10B981]/35' };
  }
  if (s.includes('development')) {
    return { bg: 'bg-[#0EA5E9]/16', text: 'text-[#38BDF8]', border: 'border-[#0EA5E9]/35' };
  }
  if (s.includes('finance')) {
    return { bg: 'bg-[#6366F1]/16', text: 'text-[#A5B4FC]', border: 'border-[#6366F1]/35' };
  }
  if (s.includes('hydropower') || s.includes('hydro')) {
    return { bg: 'bg-[#06B6D4]/16', text: 'text-[#22D3EE]', border: 'border-[#06B6D4]/35' };
  }
  if (s.includes('microfinance')) {
    return { bg: 'bg-[#F59E0B]/16', text: 'text-[#FBBF24]', border: 'border-[#F59E0B]/35' };
  }
  if (s.includes('life insurance')) {
    return { bg: 'bg-[#A855F7]/16', text: 'text-[#D8B4FE]', border: 'border-[#A855F7]/35' };
  }
  if (s.includes('insurance')) {
    return { bg: 'bg-[#8B5CF6]/16', text: 'text-[#C4B5FD]', border: 'border-[#8B5CF6]/35' };
  }
  if (s.includes('manufacturing')) {
    return { bg: 'bg-[#F43F5E]/16', text: 'text-[#FDA4AF]', border: 'border-[#F43F5E]/35' };
  }
  if (s.includes('hotel')) {
    return { bg: 'bg-[#14B8A6]/16', text: 'text-[#5EEAD4]', border: 'border-[#14B8A6]/35' };
  }
  if (s.includes('investment')) {
    return { bg: 'bg-[#38BDF8]/14', text: 'text-[#7DD3FC]', border: 'border-[#38BDF8]/30' };
  }
  return { bg: 'bg-[#1D2942]', text: 'text-[#CBD5E1]', border: 'border-[#2E4163]' };
}
