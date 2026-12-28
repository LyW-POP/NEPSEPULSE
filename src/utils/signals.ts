import type { MarketSessionStatus, MarketSnapshot, StockRow } from '../types/market.ts';
import { fmtNumber, fmtPct } from './format.ts';

export type SignalCategory = 'momentum' | 'steady' | 'oversold' | 'caution';
export type SignalFilter = 'all' | 'momentum' | 'oversold' | 'caution';
export type SignalIconKey = 'push' | 'steady' | 'bounce' | 'dip' | 'caution';

export interface StockSignal {
  label: 'Strong Push' | 'Steady' | 'Bounce' | 'Dip Watch' | 'Caution';
  category: SignalCategory;
  iconKey: SignalIconKey;
  reason: string;
  textClass: string;
  bgClass: string;
  borderClass: string;
  rangePositionPct: number; // 0 = Low, 100 = High
}

/**
 * Computes an iconic, plain-English rule-based signal for any loaded NEPSE stock
 * using % Change, closing position between Low & High (or Previous Close vs LTP),
 * and Open vs LTP. Educational summary only — never guaranteed Buy/Sell advice.
 */
export function computeStockSignal(stock: StockRow): StockSignal {
  const high = Math.max(stock.high, stock.ltp, stock.low);
  const low = Math.min(stock.low, stock.ltp, stock.high);
  const span = high - low;
  const rangePos = span > 0 ? Math.round(((stock.ltp - low) / span) * 100) : 50;
  const aboveOpen = stock.ltp >= stock.open;
  const pct = stock.changePct;
  const hasRange = stock.hasIntradayRange !== false;
  const prevRef = stock.previousClose && stock.previousClose > 0 ? stock.previousClose : stock.open;

  if (pct >= 1.5 && (hasRange ? rangePos >= 65 && aboveOpen : aboveOpen)) {
    return {
      label: 'Strong Push',
      category: 'momentum',
      iconKey: 'push',
      reason: hasRange
        ? `Up ${fmtPct(pct)} and finished near today's high (${rangePos}% of day range).`
        : `Up ${fmtPct(pct)} from previous close (Rs. ${fmtNumber(prevRef)}) to Rs. ${fmtNumber(stock.ltp)}.`,
      textClass: 'text-[#34D399]',
      bgClass: 'bg-[#10B981]/12',
      borderClass: 'border-[#10B981]/30',
      rangePositionPct: rangePos,
    };
  }

  if (pct <= -1.5 && (hasRange ? rangePos <= 35 && !aboveOpen : !aboveOpen)) {
    return {
      label: 'Caution',
      category: 'caution',
      iconKey: 'caution',
      reason: hasRange
        ? `Down ${fmtPct(pct)} and stayed near today's low (${rangePos}% of day range).`
        : `Down ${fmtPct(pct)} from previous close (Rs. ${fmtNumber(prevRef)}) to Rs. ${fmtNumber(stock.ltp)}.`,
      textClass: 'text-[#FB7185]',
      bgClass: 'bg-[#F43F5E]/12',
      borderClass: 'border-[#F43F5E]/30',
      rangePositionPct: rangePos,
    };
  }

  if (hasRange && pct <= 0.5 && rangePos >= 40 && rangePos < 70 && stock.open > low && stock.ltp > low * 1.008) {
    return {
      label: 'Bounce',
      category: 'oversold',
      iconKey: 'bounce',
      reason: `Recovered off today's low (Rs. ${fmtNumber(low, 0)}) toward mid-range.`,
      textClass: 'text-[#22D3EE]',
      bgClass: 'bg-[#06B6D4]/12',
      borderClass: 'border-[#06B6D4]/30',
      rangePositionPct: rangePos,
    };
  }

  if (pct <= -0.8 || (hasRange && pct < 0 && rangePos <= 32)) {
    return {
      label: 'Dip Watch',
      category: 'oversold',
      iconKey: 'dip',
      reason: hasRange
        ? `Pulling back (${fmtPct(pct)}) near the lower end of today's price range.`
        : `Pulling back ${fmtPct(pct)} vs previous close (Rs. ${fmtNumber(prevRef)}).`,
      textClass: 'text-[#FBBF24]',
      bgClass: 'bg-[#F59E0B]/12',
      borderClass: 'border-[#F59E0B]/30',
      rangePositionPct: rangePos,
    };
  }

  if (pct >= 0.8 && aboveOpen) {
    return {
      label: 'Steady',
      category: 'momentum',
      iconKey: 'steady',
      reason: hasRange
        ? `Holding modest gains (${fmtPct(pct)}) above opening price.`
        : `Holding modest gains (${fmtPct(pct)}) above previous close (Rs. ${fmtNumber(prevRef)}).`,
      textClass: 'text-[#34D399]',
      bgClass: 'bg-[#10B981]/10',
      borderClass: 'border-[#10B981]/25',
      rangePositionPct: rangePos,
    };
  }

  return {
    label: 'Steady',
    category: 'steady',
    iconKey: 'steady',
    reason: hasRange
      ? `Calm session (${fmtPct(pct)}) finishing around ${rangePos}% of day range.`
      : `Calm session (${fmtPct(pct)}) near previous close (Rs. ${fmtNumber(prevRef)}).`,
    textClass: 'text-[#CBD5E1]',
    bgClass: 'bg-[#1D2942]',
    borderClass: 'border-[#2E4163]',
    rangePositionPct: rangePos,
  };
}

export function matchesSignalFilter(signal: StockSignal, filter: SignalFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'momentum') return signal.category === 'momentum';
  if (filter === 'oversold') return signal.category === 'oversold';
  if (filter === 'caution') return signal.category === 'caution';
  return true;
}

export interface AfterHoursOutlook {
  finalClose: number;
  finalChange: number;
  finalChangePct: number;
  gainersCount: number;
  losersCount: number;
  unchangedCount: number;
  breadthSourceNote: string;
  strongestSector: string;
  strongestSectorAvgPct: number;
  tomorrowLabel: 'Mildly Positive' | 'Choppy' | 'Cautious' | 'Steady';
  tomorrowToneClass: string;
  tomorrowRangeText: string;
  tomorrowSummary: string;
  watchAt1030: string[];
  nextSessionLabel: string;
}

export function computeAfterHoursOutlook(
  snapshot: MarketSnapshot,
  session: MarketSessionStatus,
): AfterHoursOutlook {
  const stocks = snapshot.stocks;
  const computedGainers = stocks.filter((s) => s.changePct > 0).length;
  const computedLosers = stocks.filter((s) => s.changePct < 0).length;
  const computedFlat = stocks.filter((s) => s.changePct === 0).length;

  const useSheetCounts = stocks.length >= 40;
  const gainersCount = useSheetCounts
    ? computedGainers
    : (snapshot.indexData.advancers ?? computedGainers);
  const losersCount = useSheetCounts
    ? computedLosers
    : (snapshot.indexData.decliners ?? computedLosers);
  const unchangedCount = useSheetCounts
    ? computedFlat
    : (snapshot.indexData.unchanged ?? computedFlat);
  const breadthSourceNote = useSheetCounts
    ? `${stocks.length} loaded`
    : 'market breadth';

  const sectorTotals = new Map<string, { sum: number; count: number }>();
  for (const s of stocks) {
    const key = s.sector || 'Others';
    const prev = sectorTotals.get(key) ?? { sum: 0, count: 0 };
    sectorTotals.set(key, { sum: prev.sum + s.changePct, count: prev.count + 1 });
  }
  let strongestSector = 'Commercial Banks';
  let strongestSectorAvgPct = -Infinity;
  for (const [sector, stats] of sectorTotals.entries()) {
    if (sector === 'Others' && sectorTotals.size > 1) continue;
    const avg = stats.sum / stats.count;
    if (avg > strongestSectorAvgPct) {
      strongestSectorAvgPct = avg;
      strongestSector = sector;
    }
  }
  if (!Number.isFinite(strongestSectorAvgPct)) strongestSectorAvgPct = 0;

  let momentumCount = 0;
  let cautionCount = 0;
  let oversoldCount = 0;
  for (const s of stocks) {
    const sig = computeStockSignal(s);
    if (sig.category === 'momentum') momentumCount++;
    else if (sig.category === 'caution') cautionCount++;
    else if (sig.category === 'oversold') oversoldCount++;
  }

  const ratio = gainersCount + losersCount > 0 ? gainersCount / (gainersCount + losersCount) : 0.5;
  const nepsePct = snapshot.indexData.nepse.changePct;
  const f = snapshot.dailyForecast;
  const lowPct = f.expectedChangeLowPct;
  const highPct = f.expectedChangeHighPct;
  const swingWidth = Math.abs(highPct - lowPct);

  let tomorrowLabel: AfterHoursOutlook['tomorrowLabel'] = 'Steady';
  let tomorrowToneClass = 'text-[#22D3EE]';
  let tomorrowSummary = 'Balanced flow points to a calm open near today’s close.';

  if (swingWidth >= 2.8) {
    tomorrowLabel = 'Choppy';
    tomorrowToneClass = 'text-[#FBBF24]';
    tomorrowSummary = 'Wider recent swings suggest quick two-way moves in the first hour.';
  } else if (ratio >= 0.55 || (nepsePct > 0.1 && strongestSectorAvgPct >= 0.5)) {
    tomorrowLabel = 'Mildly Positive';
    tomorrowToneClass = 'text-[#34D399]';
    tomorrowSummary = `Broad buying led by ${strongestSector} favors a gently higher open.`;
  } else if (ratio <= 0.43 || nepsePct < -0.6) {
    tomorrowLabel = 'Cautious';
    tomorrowToneClass = 'text-[#FB7185]';
    tomorrowSummary = 'Sellers led today — watch early support before chasing bounces.';
  }

  const tomorrowRangeText = `${fmtPct(lowPct)} to ${fmtPct(highPct)}`;

  const watchAt1030: string[] = [
    `${strongestSector} (${fmtPct(strongestSectorAvgPct)} avg) opening bids`,
    momentumCount > 0
      ? `${momentumCount} Strong Push / Steady movers holding above close`
      : 'Early index trades holding above previous close',
    cautionCount > 0
      ? `${cautionCount} Caution stocks cooling before any entry`
      : `${oversoldCount} Dip Watch stocks showing fresh demand`,
  ];

  return {
    finalClose: snapshot.indexData.nepse.value,
    finalChange: snapshot.indexData.nepse.change,
    finalChangePct: snapshot.indexData.nepse.changePct,
    gainersCount,
    losersCount,
    unchangedCount,
    breadthSourceNote,
    strongestSector,
    strongestSectorAvgPct: Number(strongestSectorAvgPct.toFixed(2)),
    tomorrowLabel,
    tomorrowToneClass,
    tomorrowRangeText,
    tomorrowSummary,
    watchAt1030,
    nextSessionLabel: session.nextEventLabel,
  };
}
