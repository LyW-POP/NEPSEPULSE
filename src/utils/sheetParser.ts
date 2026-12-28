import { inferNepseSector } from './localNepseApi.ts';
import type { ForecastDirection, StockRow } from '../types/market.ts';

export interface ParseSheetResult {
  stocks: StockRow[];
  skippedRows: number;
  detectedFormat: 'json' | 'csv' | 'tsv' | 'whitespace';
  error?: string;
}

function inferMeta(symbol: string, explicitName?: string, explicitSector?: string): {
  companyName: string;
  sector: string;
} {
  const companyName = explicitName?.trim() || symbol;
  const sector = explicitSector?.trim() || inferNepseSector(symbol, explicitName);
  return { companyName, sector };
}

function parseNum(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[%,$Rs\s]|NPR/gi, '').trim();
  if (!cleaned || cleaned === '-' || cleaned === '—' || cleaned.toLowerCase() === 'n/a') return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9%]/g, '');
}

type ColumnRole =
  | 'symbol'
  | 'companyName'
  | 'sector'
  | 'ltp'
  | 'closePrice'
  | 'change'
  | 'changePct'
  | 'open'
  | 'high'
  | 'low'
  | 'volume'
  | 'previousClose'
  | 'turnover'
  | 'ignore';

function mapHeaderToRole(raw: string): ColumnRole {
  const h = normalizeHeader(raw);
  if (!h) return 'ignore';
  if (['symbol', 'scrip', 'ticker', 'stock', 'code'].includes(h)) return 'symbol';
  if (['company', 'companyname', 'name', 'security', 'securityname'].includes(h)) return 'companyName';
  if (['sector', 'group', 'category', 'subindex'].includes(h)) return 'sector';
  if (['ltp', 'lasttradedprice', 'lastprice', 'price'].includes(h)) return 'ltp';
  if (['close', 'closeprice', 'closingprice'].includes(h)) return 'closePrice';
  if (['%change', '%chg', 'pctchange', 'percentchange', 'percentagechange', 'chg%', 'change%', 'diff%'].includes(h)) return 'changePct';
  if (['change', 'chg', 'pointchange', 'diff', 'netchange'].includes(h)) return 'change';
  if (['open', 'opening', 'openprice'].includes(h)) return 'open';
  if (['high', 'max', 'highprice', 'dayhigh'].includes(h)) return 'high';
  if (['low', 'min', 'lowprice', 'daylow'].includes(h)) return 'low';
  if (['qty', 'quantity', 'volume', 'vol', 'shares', 'tradedshares', 'totalqty', 'totaltradequantity'].includes(h)) return 'volume';
  if (['pclose', 'prevclose', 'previousclose', 'prclose', 'prev', 'yesterdayclose', 'pc'].includes(h)) return 'previousClose';
  if (['turnover', 'amount', 'value'].includes(h)) return 'turnover';
  return 'ignore';
}

function buildStockRow(fields: {
  symbol: string;
  companyName?: string;
  sector?: string;
  ltp: number;
  closePrice?: number | null;
  change?: number | null;
  changePct?: number | null;
  open?: number | null;
  high?: number | null;
  low?: number | null;
  volume?: number | null;
  previousClose?: number | null;
  turnover?: number | null;
}): StockRow | null {
  const symbol = fields.symbol.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[A-Z0-9]{2,14}$/.test(symbol)) return null;
  if (!Number.isFinite(fields.ltp) || fields.ltp <= 0) return null;

  const ltp = Number(fields.ltp.toFixed(2));
  let prevClose = fields.previousClose && fields.previousClose > 0 ? fields.previousClose : null;
  let change = fields.change ?? null;
  let changePct = fields.changePct ?? null;

  if (change === null && prevClose !== null) {
    change = ltp - prevClose;
  }
  if (prevClose === null && change !== null) {
    prevClose = ltp - change;
  }
  if (changePct === null && prevClose !== null && prevClose > 0 && change !== null) {
    changePct = (change / prevClose) * 100;
  }
  if (change === null && changePct !== null && changePct > -99) {
    prevClose = ltp / (1 + changePct / 100);
    change = ltp - prevClose;
  }

  const safeChange = Number((change ?? 0).toFixed(2));
  const safePct = Number((changePct ?? 0).toFixed(2));
  const safePrev = Number((prevClose ?? ltp - safeChange).toFixed(2));

  const open = Number((fields.open && fields.open > 0 ? fields.open : safePrev > 0 ? safePrev : ltp).toFixed(2));
  const highRaw = fields.high && fields.high > 0 ? fields.high : Math.max(ltp, open);
  const lowRaw = fields.low && fields.low > 0 ? fields.low : Math.min(ltp, open);
  const high = Number(Math.max(highRaw, ltp, open).toFixed(2));
  const low = Number(Math.min(lowRaw, ltp, open).toFixed(2));
  const volume = Math.max(0, Math.round(fields.volume ?? 0));

  // Derive realistic rule-based range band from day swing + gentle momentum drift
  const daySwingPct = high > low && ltp > 0 ? ((high - low) / ltp) * 100 : 2.0;
  const bandPct = Math.max(1.2, Math.min(5.0, daySwingPct * 0.75 + 0.85));
  const driftPct = Math.max(-1.6, Math.min(1.6, safePct * 0.25));
  const expectedRangeLow = Number(Math.max(1, ltp * (1 + (driftPct - bandPct) / 100)).toFixed(2));
  const expectedRangeHigh = Number((ltp * (1 + (driftPct + bandPct) / 100)).toFixed(2));

  const directionBias: ForecastDirection =
    safePct >= 0.75 ? 'Up' : safePct <= -0.75 ? 'Down' : 'Sideways';
  const confidencePct = Math.max(40, Math.min(72, Math.round(62 - bandPct * 3)));

  const meta = inferMeta(symbol, fields.companyName, fields.sector);

  const closePrice = fields.closePrice && fields.closePrice > 0 ? Number(fields.closePrice.toFixed(2)) : ltp;
  const hasIntradayRange = Boolean((fields.open && fields.open > 0) || (fields.high && fields.high > 0) || (fields.low && fields.low > 0));

  return {
    symbol,
    companyName: meta.companyName,
    sector: meta.sector,
    ltp,
    change: safeChange,
    changePct: safePct,
    open,
    high,
    low,
    closePrice,
    hasIntradayRange,
    volume,
    turnover: fields.turnover ?? undefined,
    previousClose: safePrev,
    directionBias,
    expectedRangeLow,
    expectedRangeHigh,
    confidencePct,
    note: `Day range Rs. ${low.toFixed(0)}–${high.toFixed(0)} (${safePct >= 0 ? '+' : ''}${safePct.toFixed(2)}%)`,
  };
}

function splitCsvLine(line: string, delimiter: ',' | '\t'): string[] {
  if (delimiter === '\t') {
    return line.split('\t').map((c) => c.trim().replace(/^"|"$/g, ''));
  }
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Parses pasted tables (ShareSansar / MeroLagani copy-paste), CSV, TSV, or JSON
 * with zero hardcoded company cap so all ~280+ NEPSE companies import cleanly.
 */
export function parseMarketSheetText(rawText: string): ParseSheetResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { stocks: [], skippedRows: 0, detectedFormat: 'csv', error: 'Paste table rows or upload a CSV/JSON file first.' };
  }

  // 1. JSON array or object containing rows
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray((parsed as { stocks?: unknown[] })?.stocks)
          ? (parsed as { stocks: unknown[] }).stocks
          : Array.isArray((parsed as { data?: unknown[] })?.data)
            ? (parsed as { data: unknown[] }).data
            : null;
      if (!list) {
        return {
          stocks: [],
          skippedRows: 0,
          detectedFormat: 'json',
          error: 'JSON should be an array of stock objects (e.g., [{ "symbol": "NABIL", "ltp": 534, ... }]).',
        };
      }
      const dedup = new Map<string, StockRow>();
      let skipped = 0;
      for (const item of list) {
        if (!item || typeof item !== 'object') {
          skipped++;
          continue;
        }
        const obj = item as Record<string, unknown>;
        const find = (roles: ColumnRole[]) => {
          for (const [k, v] of Object.entries(obj)) {
            if (roles.includes(mapHeaderToRole(k))) return v;
          }
          return undefined;
        };
        const sym = String(find(['symbol']) ?? '');
        const ltp = parseNum(find(['ltp'])) ?? parseNum(find(['closePrice']));
        if (!sym || ltp === null) {
          skipped++;
          continue;
        }
        const row = buildStockRow({
          symbol: sym,
          companyName: find(['companyName']) ? String(find(['companyName'])) : undefined,
          sector: find(['sector']) ? String(find(['sector'])) : undefined,
          ltp,
          closePrice: parseNum(find(['closePrice'])),
          change: parseNum(find(['change'])),
          changePct: parseNum(find(['changePct'])),
          open: parseNum(find(['open'])),
          high: parseNum(find(['high'])),
          low: parseNum(find(['low'])),
          volume: parseNum(find(['volume'])),
          previousClose: parseNum(find(['previousClose'])),
          turnover: parseNum(find(['turnover'])),
        });
        if (row) dedup.set(row.symbol, row);
        else skipped++;
      }
      return {
        stocks: Array.from(dedup.values()),
        skippedRows: skipped,
        detectedFormat: 'json',
        error: dedup.size === 0 ? 'No valid stock rows found inside the JSON file.' : undefined,
      };
    } catch {
      return {
        stocks: [],
        skippedRows: 0,
        detectedFormat: 'json',
        error: 'Could not read JSON format. Check brackets and quotes.',
      };
    }
  }

  // 2. Delimited text (CSV, TSV from Excel/browser table copy, or whitespace-separated)
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const sampleLine = lines[0];
  let detectedFormat: 'csv' | 'tsv' | 'whitespace' = 'csv';
  const splitRow = (line: string): string[] => {
    if (line.includes('\t')) return splitCsvLine(line, '\t');
    if (line.includes(',')) return splitCsvLine(line, ',');
    return line.split(/\s{2,}|\s+/).map((c) => c.trim());
  };

  if (sampleLine.includes('\t')) detectedFormat = 'tsv';
  else if (sampleLine.includes(',')) detectedFormat = 'csv';
  else detectedFormat = 'whitespace';

  // Detect whether line 0 (or line 1) is a header row
  let headerRowIdx = -1;
  let roles: ColumnRole[] = [];
  for (let i = 0; i < Math.min(3, lines.length); i++) {
    const cells = splitRow(lines[i]);
    const mapped = cells.map(mapHeaderToRole);
    const hasSymbol = mapped.includes('symbol');
    const hasLtp = mapped.includes('ltp');
    if (hasSymbol && hasLtp) {
      headerRowIdx = i;
      roles = mapped;
      break;
    }
  }

  // Fallback default column order matching MeroLagani / ShareSansar live table:
  // Symbol, LTP, % Change, Open, High, Low, Qty, PClose
  if (headerRowIdx === -1) {
    roles = ['symbol', 'ltp', 'changePct', 'open', 'high', 'low', 'volume', 'previousClose'];
  }

  const dedup = new Map<string, StockRow>();
  let skipped = 0;

  const startIdx = headerRowIdx === -1 ? 0 : headerRowIdx + 1;
  for (let i = startIdx; i < lines.length; i++) {
    const cells = splitRow(lines[i]);
    if (cells.length < 2) {
      skipped++;
      continue;
    }

    // Handle optional leading serial number column ("1  NABIL  534.00  ...") when headerless
    let offset = 0;
    if (headerRowIdx === -1 && /^\d+$/.test(cells[0]) && /^[A-Za-z][A-Za-z0-9]{1,12}$/.test(cells[1])) {
      offset = 1;
    }

    const bucket: Record<ColumnRole, string | undefined> = {
      symbol: undefined,
      companyName: undefined,
      sector: undefined,
      ltp: undefined,
      closePrice: undefined,
      change: undefined,
      changePct: undefined,
      open: undefined,
      high: undefined,
      low: undefined,
      volume: undefined,
      previousClose: undefined,
      turnover: undefined,
      ignore: undefined,
    };

    for (let c = 0; c < roles.length && c + offset < cells.length; c++) {
      const role = roles[c];
      if (role !== 'ignore' && bucket[role] === undefined) {
        bucket[role] = cells[c + offset];
      }
    }

    const symRaw = bucket.symbol ?? '';
    const ltp = parseNum(bucket.ltp) ?? parseNum(bucket.closePrice);
    if (!symRaw || ltp === null) {
      skipped++;
      continue;
    }

    const row = buildStockRow({
      symbol: symRaw,
      companyName: bucket.companyName,
      sector: bucket.sector,
      ltp,
      closePrice: parseNum(bucket.closePrice),
      change: parseNum(bucket.change),
      changePct: parseNum(bucket.changePct),
      open: parseNum(bucket.open),
      high: parseNum(bucket.high),
      low: parseNum(bucket.low),
      volume: parseNum(bucket.volume),
      previousClose: parseNum(bucket.previousClose),
      turnover: parseNum(bucket.turnover),
    });

    if (row) {
      dedup.set(row.symbol, row);
    } else {
      skipped++;
    }
  }

  return {
    stocks: Array.from(dedup.values()),
    skippedRows: skipped,
    detectedFormat,
    error:
      dedup.size === 0
        ? 'Could not detect any valid stock rows. Make sure columns include Symbol and LTP (e.g. Symbol, LTP, % Change, Open, High, Low, Qty, PClose).'
        : undefined,
  };
}

export const SAMPLE_IMPORT_CSV = `Symbol,LTP,% Change,Open,High,Low,Qty,PClose
NABIL,534.00,1.14,528.00,537.50,526.50,164200,528.00
NICA,416.00,0.85,412.50,419.50,411.50,129800,412.50
UPPER,214.00,2.29,210.00,217.50,208.50,286540,209.20
SHIVM,564.00,1.66,556.00,569.00,553.00,165890,554.80
HDL,1318.00,-1.05,1335.00,1342.00,1312.00,42150,1332.00
MFIL,618.00,-1.28,628.00,632.00,614.00,89410,626.00
API,248.00,2.69,242.00,251.50,240.00,251340,241.50
GBIME,232.00,1.09,229.50,233.50,228.50,248600,229.50`;
