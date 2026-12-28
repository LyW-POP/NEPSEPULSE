import { SEED_STOCKS } from '../data/seedData.ts';
import type { ForecastDirection, StockRow } from '../types/market.ts';

export const LOCAL_NEPSE_API_PROXY_PATH = '/nepse-api/api/v1/market/today-price';
export const LOCAL_NEPSE_API_TIMEOUT_MS = 4000;

export interface LocalTodayPriceItem {
  securityId?: string | number;
  securityName?: string;
  symbol?: string;
  indexId?: number;
  totalTradeQuantity?: number;
  lastTradedPrice?: number;
  percentageChange?: number;
  previousClose?: number;
  closePrice?: number;
}

export interface LocalTodayPriceResponse {
  status: string;
  timestamp?: string;
  message?: string;
  data?: LocalTodayPriceItem[];
}

export interface LocalApiFetchResult {
  ok: boolean;
  stocks: StockRow[];
  timestamp?: string;
  error?: string;
}

const KNOWN_SECTORS_BY_SYMBOL = new Map<string, { name: string; sector: string }>();
for (const s of SEED_STOCKS) {
  KNOWN_SECTORS_BY_SYMBOL.set(s.symbol, { name: s.companyName, sector: s.sector });
}

const SYMBOL_SECTOR_HINTS: Array<{ match: RegExp; sector: string }> = [
  { match: /^(NABIL|NICA|GBIME|SCB|EBL|SANIMA|SBI|HBL|KBL|MBL|NBL|ADBL|PCBL|CZBIL|SBL|NIMB|PRVU|LSL|NMB)$/i, sector: 'Commercial Banks' },
  { match: /^(MNBBL|GBBL|JBBL|KSBBL|SHINE|SADBL|LBBL|SAPDBL|CORBL|MLBL|EDBL|MDB|KRBL|GRDBL|SINDU)$/i, sector: 'Development Banks' },
  { match: /^(MFIL|ICFC|GFCL|GMFIL|BFC|CFCL|GUFL|JFL|MPFL|NFS|PFL|PROFL|RLFL|SFCL|SIFC)$/i, sector: 'Finance' },
  { match: /^(UPPER|CHCL|API|SHPC|NHPC|BPCL|AKPL|AHPC|BARUN|CHL|DHPL|GHL|GLH|HDHPC|HPPL|KKHC|KPCL|MHNL|NGPL|NYADI|PMHPL|PPCL|RADHI|RHPL|RIDI|RURU|SAHAS|SHEL|SJCL|SPDL|SSHL|TPC|UMHL|UNHPL|UPCL|MANDU|BHDC|MBJC|MHCL|MKJC|MHL|PHCL|RAWA|SIKLES|SMHL|TAMOR|TSHL|USHEC|UHEWA)$/i, sector: 'Hydropower' },
  { match: /^(NLIC|LICN|NLICL|ALICL|SJLIC|CLI|ILI|PMLI|RNLI|SNLI|SRLI|HLI)$/i, sector: 'Life Insurance' },
  { match: /^(SICL|NIL|IGI|HEI|NICL|NLG|PRIN|RBCL|SALICO|SGIC|SPIL|UAIL)$/i, sector: 'Non-Life Insurance' },
  { match: /^(CBBL|NUBL|SWBBL|DDBL|FOWAD|SKBBL|RSDC|FMDBL|GILB|GLBSL|GMFBS|HLBSL|ILBS|JSLBB|KLBSL|KMCDB|LLBS|MLBBL|MLBSL|MSLB|NADEP|NESDO|NMBMF|SLBBL|SMATA|SMB|SMFBS|SWMF|ULBSL|USLB|VLBS|WNLB|ACLBSL)$/i, sector: 'Microfinance' },
  { match: /^(SHIVM|HDL|UNL|BNL|BNT|GCIL|SARBTM|SONA)$/i, sector: 'Manufacturing' },
  { match: /^(SHL|OHL|TRH|CGH|KDL|CITY)$/i, sector: 'Hotels & Tourism' },
  { match: /^(CIT|HIDCL|NRN|NIFRA|CHDC|ENL|HATHY|STC|BBC)$/i, sector: 'Investment' },
  { match: /^(NTC|NWCL|MKCL|NRM)$/i, sector: 'Others' },
];

/**
 * Classifies a NEPSE company into a clean sector using its official securityName
 * first, then known ticker mappings so all 280+ local API stocks group accurately.
 */
export function inferNepseSector(symbol: string, securityName?: string): string {
  const known = KNOWN_SECTORS_BY_SYMBOL.get(symbol);
  if (known?.sector) return known.sector;

  const name = (securityName ?? '').toLowerCase();
  if (name) {
    if (name.includes('laghubitta') || name.includes('microfinance') || name.includes('micro finance')) {
      return 'Microfinance';
    }
    if (name.includes('life insurance')) {
      return 'Life Insurance';
    }
    if (name.includes('insurance') || name.includes('bima') || name.includes('reinsurance')) {
      return 'Non-Life Insurance';
    }
    if (name.includes('development bank') || name.includes('bikas bank')) {
      return 'Development Banks';
    }
    if (name.includes('finance')) {
      return 'Finance';
    }
    if (
      name.includes('hydropower') ||
      name.includes('hydro power') ||
      name.includes('hydro') ||
      name.includes('jalavidhyut') ||
      name.includes('jalbidhyut') ||
      name.includes('urja') ||
      name.includes('power company') ||
      name.includes('energy')
    ) {
      return 'Hydropower';
    }
    if (name.includes('hotel') || name.includes('resort') || name.includes('tourism') || name.includes('cable car')) {
      return 'Hotels & Tourism';
    }
    if (
      name.includes('cement') ||
      name.includes('distillery') ||
      name.includes('bottlers') ||
      name.includes('unilever') ||
      name.includes('manufacturing') ||
      name.includes('spinning') ||
      name.includes('industries')
    ) {
      return 'Manufacturing';
    }
    if (name.includes('investment') || name.includes('capital') || name.includes('infrastructure bank') || name.includes('mutual fund')) {
      return 'Investment';
    }
    if (name.includes('bank limited') || name.includes('bank ltd') || /\bbank\b/.test(name)) {
      return 'Commercial Banks';
    }
  }

  const hint = SYMBOL_SECTOR_HINTS.find((h) => h.match.test(symbol));
  return hint?.sector ?? 'Others';
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/**
 * Maps the exact JSON items returned by http://localhost:8080/api/v1/market/today-price
 * into StockRow entries used by the Market Sheet, Top Gainers/Losers, Signals, and After-Hours Outlook.
 */
export function mapTodayPriceItemsToStockRows(items: LocalTodayPriceItem[]): StockRow[] {
  const dedup = new Map<string, StockRow>();

  for (const item of items) {
    if (!item || typeof item !== 'object') continue;

    const symbol = String(item.symbol ?? '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    if (!/^[A-Z0-9]{2,14}$/.test(symbol)) continue;

    const ltpRaw = toFiniteNumber(item.lastTradedPrice) ?? toFiniteNumber(item.closePrice);
    if (ltpRaw === null || ltpRaw <= 0) continue;

    const ltp = Number(ltpRaw.toFixed(2));
    const closeRaw = toFiniteNumber(item.closePrice);
    const closePrice = closeRaw !== null && closeRaw > 0 ? Number(closeRaw.toFixed(2)) : ltp;

    const prevRaw = toFiniteNumber(item.previousClose);
    let pctRaw = toFiniteNumber(item.percentageChange);

    let previousClose = prevRaw !== null && prevRaw > 0 ? prevRaw : null;
    if (previousClose === null && pctRaw !== null && pctRaw > -99) {
      previousClose = ltp / (1 + pctRaw / 100);
    }
    const safePrev = Number((previousClose ?? ltp).toFixed(2));

    const change = Number((ltp - safePrev).toFixed(2));
    if (pctRaw === null && safePrev > 0) {
      pctRaw = (change / safePrev) * 100;
    }
    const changePct = Number((pctRaw ?? 0).toFixed(2));

    const volumeRaw = toFiniteNumber(item.totalTradeQuantity) ?? 0;
    const volume = Math.max(0, Math.round(volumeRaw));
    const turnover = Number((ltp * volume).toFixed(2));

    // Anchor range metadata honestly to prevClose/close/LTP since this endpoint omits intraday OHLC
    const open = safePrev;
    const high = Number(Math.max(safePrev, ltp, closePrice).toFixed(2));
    const low = Number(Math.min(safePrev, ltp, closePrice).toFixed(2));

    // Lightweight rule-based next-session range estimate calculated purely in JS
    const moveMag = Math.abs(changePct);
    const bandPct = Math.max(1.2, Math.min(4.8, moveMag * 0.65 + 1.35));
    const driftPct = Math.max(-1.5, Math.min(1.5, changePct * 0.25));
    const expectedRangeLow = Number(Math.max(1, ltp * (1 + (driftPct - bandPct) / 100)).toFixed(2));
    const expectedRangeHigh = Number((ltp * (1 + (driftPct + bandPct) / 100)).toFixed(2));

    const directionBias: ForecastDirection =
      changePct >= 0.75 ? 'Up' : changePct <= -0.75 ? 'Down' : 'Sideways';
    const confidencePct = Math.max(42, Math.min(72, Math.round(62 - bandPct * 2.8)));

    const known = KNOWN_SECTORS_BY_SYMBOL.get(symbol);
    const companyName = String(item.securityName ?? '').trim() || known?.name || symbol;
    const sector = inferNepseSector(symbol, companyName);

    dedup.set(symbol, {
      symbol,
      companyName,
      sector,
      securityId: item.securityId !== undefined ? String(item.securityId) : undefined,
      indexId: typeof item.indexId === 'number' ? item.indexId : undefined,
      ltp,
      change,
      changePct,
      open,
      high,
      low,
      closePrice,
      hasIntradayRange: false,
      volume,
      turnover,
      previousClose: safePrev,
      directionBias,
      expectedRangeLow,
      expectedRangeHigh,
      confidencePct,
      note: `Prev Rs. ${safePrev.toFixed(2)} → Close Rs. ${closePrice.toFixed(2)} (${changePct >= 0 ? '+' : ''}${changePct.toFixed(2)}%)`,
    });
  }

  return Array.from(dedup.values());
}

/**
 * Fetches live NEPSE today-price rows from the proxied local API endpoint
 * (`/nepse-api/api/v1/market/today-price` -> `http://localhost:8080/api/v1/market/today-price`).
 */
export async function fetchLocalNepseTodayPrices(
  timeoutMs = LOCAL_NEPSE_API_TIMEOUT_MS,
): Promise<LocalApiFetchResult> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(LOCAL_NEPSE_API_PROXY_PATH, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        ok: false,
        stocks: [],
        error: `Local API returned HTTP ${response.status}.`,
      };
    }

    const payload = (await response.json()) as LocalTodayPriceResponse;
    if (!payload || payload.status !== 'success' || !Array.isArray(payload.data)) {
      return {
        ok: false,
        stocks: [],
        error: payload?.message || 'Local API (localhost:8080) is not reachable.',
      };
    }

    const stocks = mapTodayPriceItemsToStockRows(payload.data);
    if (stocks.length === 0) {
      return {
        ok: false,
        stocks: [],
        error: 'Local API returned an empty data list.',
      };
    }

    return {
      ok: true,
      stocks,
      timestamp: typeof payload.timestamp === 'string' && payload.timestamp ? payload.timestamp : new Date().toISOString(),
    };
  } catch (err) {
    const isTimeout = err instanceof DOMException && err.name === 'AbortError';
    return {
      ok: false,
      stocks: [],
      error: isTimeout
        ? 'Local API (localhost:8080) timed out.'
        : 'Local API (localhost:8080) is not reachable.',
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export function formatApiTimestampLabel(timestamp?: string): string {
  if (!timestamp) return 'Local API';
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) return 'Local API';
  try {
    const formatted = new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: 'Asia/Kathmandu',
    }).format(d);
    return `Local API · ${formatted} NPT`;
  } catch {
    return 'Local API';
  }
}
