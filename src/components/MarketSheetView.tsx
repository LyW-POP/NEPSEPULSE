import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowDownRight,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  Banknote,
  BarChart3,
  ChevronsRight,
  FileSpreadsheet,
  Flame,
  Gauge,
  ImagePlus,
  Search,
  Star,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { MarketSessionStatus, MarketSnapshot, StockRow } from '../types/market.ts';
import { getShortCompanyName } from '../utils/companyDisplay.ts';
import { getLogoPackStats, saveShowLogosPref } from '../utils/logoStore.ts';
import {
  fmtCompactVolume,
  fmtNumber,
  fmtPct,
  fmtSigned,
  fmtVolume,
  getToneClasses,
} from '../utils/format.ts';
import { buildMarketPlainSummary } from '../utils/plainEnglish.ts';
import {
  computeStockSignal,
  matchesSignalFilter,
  type SignalFilter,
  type StockSignal,
} from '../utils/signals.ts';
import { AfterHoursPanel } from './AfterHoursPanel.tsx';
import { CompanyBadge, useLogoPreferences } from './CompanyBadge.tsx';
import { ForecastCard } from './ForecastCard.tsx';
import { type ChartViewMode, ForecastChart } from './ForecastChart.tsx';
import { InfoTip } from './InfoTip.tsx';
import { LogoManagerModal } from './LogoManagerModal.tsx';
import { MarketSheetImportModal } from './MarketSheetImportModal.tsx';
import {
  MarketBreadthBar,
  MiniSparkline,
  SectorHeatGrid,
  SessionRangeBar,
  SignalBadge,
} from './MarketVisuals.tsx';
import { SessionBanner } from './SessionBanner.tsx';
import { SourcesList } from './SourcesList.tsx';

type SortKey =
  | 'symbol'
  | 'ltp'
  | 'change'
  | 'changePct'
  | 'previousClose'
  | 'closePrice'
  | 'volume'
  | 'confidencePct';

interface MarketSheetViewProps {
  session: MarketSessionStatus;
  snapshot: MarketSnapshot | null;
  isLoading: boolean;
  error: string | null;
  fallbackNotice: string | null;
  watchlist: string[];
  onRetry: () => void;
  onToggleWatchlist: (symbol: string) => void;
  onSelectCompany: (symbol: string) => void;
  onImportSheet: (stocks: StockRow[], label: string) => void;
}

const SECTOR_FILTERS = [
  'All',
  'Commercial Banks',
  'Hydropower',
  'Insurance',
  'Microfinance',
  'Development Banks',
  'Finance',
  'Manufacturing',
  'Hotels & Tourism',
  'Investment',
  'Others',
] as const;

const SIGNAL_FILTERS: Array<{ id: SignalFilter; label: string; icon: typeof Flame | null }> = [
  { id: 'all', label: 'All', icon: null },
  { id: 'momentum', label: 'Strong Push', icon: Flame },
  { id: 'oversold', label: 'Dip Watch', icon: TrendingDown },
  { id: 'caution', label: 'Caution', icon: AlertTriangle },
];

const INITIAL_PAGE_SIZE = 60;

function stockSparkValues(stock: StockRow): number[] {
  const prev = stock.previousClose && stock.previousClose > 0 ? stock.previousClose : stock.open;
  const close = stock.closePrice ?? stock.ltp;
  if (stock.hasIntradayRange !== false) {
    return [prev, stock.open, stock.low, stock.high, close, stock.ltp];
  }
  const mid = prev + (stock.ltp - prev) * 0.48;
  return [prev, prev * 0.999 + mid * 0.001, mid, (mid + close) / 2, close, stock.ltp];
}

export function MarketSheetView({
  session,
  snapshot,
  isLoading,
  error,
  fallbackNotice,
  watchlist,
  onRetry,
  onToggleWatchlist,
  onSelectCompany,
  onImportSheet,
}: MarketSheetViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSector, setActiveSector] = useState<string>('All');
  const [signalFilter, setSignalFilter] = useState<SignalFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('volume');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [chartMode, setChartMode] = useState<ChartViewMode>('simple');
  const [importOpen, setImportOpen] = useState(false);
  const [logoModalOpen, setLogoModalOpen] = useState(false);
  const [showAllRows, setShowAllRows] = useState(false);
  const { showLogos, logoVersion } = useLogoPreferences();
  const companySymbols = useMemo(
    () => (snapshot?.stocks ?? []).map((s) => s.symbol),
    [snapshot],
  );
  const logoStats = useMemo(
    () => getLogoPackStats(companySymbols),
    [companySymbols, logoVersion],
  );

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'symbol' ? 'asc' : 'desc');
    }
  };

  const stocksWithSignals = useMemo<Array<{ stock: StockRow; signal: StockSignal }>>(() => {
    const stocks = snapshot?.stocks ?? [];
    return stocks.map((stock) => ({
      stock,
      signal: computeStockSignal(stock),
    }));
  }, [snapshot]);

  const signalCounts = useMemo(() => {
    const counts = { all: stocksWithSignals.length, momentum: 0, oversold: 0, caution: 0 };
    for (const item of stocksWithSignals) {
      if (item.signal.category === 'momentum') counts.momentum++;
      else if (item.signal.category === 'oversold') counts.oversold++;
      else if (item.signal.category === 'caution') counts.caution++;
    }
    return counts;
  }, [stocksWithSignals]);

  const topGainers = useMemo(() => {
    return [...(snapshot?.stocks ?? [])]
      .sort((a, b) => b.changePct - a.changePct)
      .slice(0, 5);
  }, [snapshot]);

  const topLosers = useMemo(() => {
    return [...(snapshot?.stocks ?? [])]
      .sort((a, b) => a.changePct - b.changePct)
      .slice(0, 5);
  }, [snapshot]);

  const breadth = useMemo(() => {
    const stocks = snapshot?.stocks ?? [];
    const useSheet = stocks.length >= 40;
    const adv = useSheet
      ? stocks.filter((s) => s.changePct > 0).length
      : (snapshot?.indexData.advancers ?? stocks.filter((s) => s.changePct > 0).length);
    const dec = useSheet
      ? stocks.filter((s) => s.changePct < 0).length
      : (snapshot?.indexData.decliners ?? stocks.filter((s) => s.changePct < 0).length);
    const flat = useSheet
      ? stocks.filter((s) => s.changePct === 0).length
      : (snapshot?.indexData.unchanged ?? stocks.filter((s) => s.changePct === 0).length);
    return { adv, dec, flat };
  }, [snapshot]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return stocksWithSignals
      .filter(({ stock: s, signal }) => {
        if (!matchesSignalFilter(signal, signalFilter)) return false;

        if (activeSector !== 'All') {
          if (activeSector === 'Insurance') {
            if (!s.sector.toLowerCase().includes('insurance')) return false;
          } else if (activeSector === 'Commercial Banks') {
            if (!s.sector.toLowerCase().includes('commercial')) return false;
          } else if (activeSector === 'Development Banks') {
            if (!s.sector.toLowerCase().includes('development')) return false;
          } else if (activeSector === 'Hotels & Tourism') {
            if (!s.sector.toLowerCase().includes('hotel')) return false;
          } else if (!s.sector.toLowerCase().includes(activeSector.toLowerCase())) {
            return false;
          }
        }
        if (!q) return true;
        return (
          s.symbol.toLowerCase().includes(q) ||
          s.companyName.toLowerCase().includes(q) ||
          s.sector.toLowerCase().includes(q) ||
          signal.label.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const av =
          sortKey === 'closePrice'
            ? (a.stock.closePrice ?? a.stock.ltp)
            : (a.stock[sortKey] ?? 0);
        const bv =
          sortKey === 'closePrice'
            ? (b.stock.closePrice ?? b.stock.ltp)
            : (b.stock[sortKey] ?? 0);
        if (typeof av === 'string' && typeof bv === 'string') {
          return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
        }
        const na = Number(av);
        const nb = Number(bv);
        return sortDir === 'asc' ? na - nb : nb - na;
      });
  }, [stocksWithSignals, searchQuery, activeSector, signalFilter, sortKey, sortDir]);

  const displayedItems = useMemo(() => {
    if (showAllRows || filteredItems.length <= INITIAL_PAGE_SIZE) return filteredItems;
    return filteredItems.slice(0, INITIAL_PAGE_SIZE);
  }, [filteredItems, showAllRows]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = searchQuery.trim().toUpperCase();
    if (/^[A-Z0-9]{2,14}$/.test(cleaned)) {
      onSelectCompany(cleaned);
    } else if (filteredItems.length === 1) {
      onSelectCompany(filteredItems[0].stock.symbol);
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="w-3 h-3 opacity-40" />;
    return sortDir === 'asc' ? <ArrowUp className="w-3 h-3 text-[#22D3EE]" /> : <ArrowDown className="w-3 h-3 text-[#22D3EE]" />;
  };

  const nepse = snapshot?.indexData.nepse;
  const sensitive = snapshot?.indexData.sensitive;
  const floatIdx = snapshot?.indexData.float;
  const totalLoaded = snapshot?.stocks.length ?? 0;
  const nepseSpark = useMemo(() => snapshot?.indexHistory.map((p) => p.value) ?? [], [snapshot]);
  const plainSummary = snapshot
    ? buildMarketPlainSummary(snapshot, session.isTradingWindow)
    : null;
  const isCustomTickerSearch =
    searchQuery.trim().length >= 2 && /^[A-Za-z0-9]{2,14}$/.test(searchQuery.trim());

  return (
    <div className="space-y-6">
      {/* Live status bar during trading hours; After-Hours Summary & Tomorrow's Outlook when closed */}
      {!session.isTradingWindow && snapshot ? (
        <AfterHoursPanel session={session} snapshot={snapshot} />
      ) : (
        <SessionBanner
          session={session}
          fetchedAt={snapshot?.fetchedAt}
          asOfDateLabel={snapshot?.asOfDateLabel}
          sourceStatus={snapshot?.sourceStatus}
        />
      )}

      {/* Compact Amber Status when localhost:8080 cannot be reached */}
      {fallbackNotice && (
        <div
          role="status"
          className="bg-[#F59E0B]/10 border border-[#F59E0B]/30 rounded-lg px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-[#FCD34D]"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0 text-[#F59E0B]" />
            <span className="truncate font-medium">{fallbackNotice}</span>
          </div>
          <button
            type="button"
            onClick={onRetry}
            disabled={isLoading}
            className="text-xs font-semibold text-[#FDE68A] underline hover:text-white disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isLoading ? 'Checking...' : 'Retry'}
          </button>
        </div>
      )}

      {error && !fallbackNotice && (
        <div
          role="alert"
          className="bg-[#F43F5E]/10 border border-[#F43F5E]/30 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-[#FDA4AF]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-[#F43F5E]" />
            <p className="font-medium">{error}</p>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="px-3 py-1.5 text-xs font-semibold bg-[#182238] border border-[#F43F5E]/40 text-[#FDA4AF] hover:bg-[#F43F5E]/20 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Try Again
          </button>
        </div>
      )}

      {snapshot && nepse && sensitive && floatIdx && (
        <>
          {/* Headline 4-Column KPI Strip with Sparkline & Breadth Gauge */}
          <section aria-label="NEPSE headline indices" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
            <div className="bg-[#121A2B] border border-[#1F2D46] rounded-xl p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-[#94A3B8] inline-flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-[#22D3EE]" />
                  NEPSE Index
                </p>
                <p className="font-mono tabular-nums text-2xl font-bold text-[#F1F5F9] mt-1">
                  {fmtNumber(nepse.value)}
                </p>
                <p className={`font-mono tabular-nums text-xs font-semibold mt-1 inline-flex items-center gap-1 ${getToneClasses(nepse.change)}`}>
                  {nepse.change > 0 ? <ArrowUpRight className="w-3.5 h-3.5" /> : nepse.change < 0 ? <ArrowDownRight className="w-3.5 h-3.5" /> : null}
                  {fmtSigned(nepse.change)} ({fmtPct(nepse.changePct)})
                </p>
              </div>
              <MiniSparkline values={nepseSpark} positive={nepse.change >= 0} width={78} height={36} />
            </div>

            <div className="bg-[#121A2B] border border-[#1F2D46] rounded-xl p-4 flex flex-col justify-between">
              <p className="text-xs text-[#94A3B8] inline-flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5 text-[#94A3B8]" />
                Sensitive / Float
                <InfoTip text="Sensitive tracks Class-A large companies. Float tracks publicly tradable shares." />
              </p>
              <div className="grid grid-cols-2 gap-3 mt-2">
                <div>
                  <p className="font-mono tabular-nums text-lg font-bold text-[#F1F5F9]">
                    {fmtNumber(sensitive.value)}
                  </p>
                  <p className={`font-mono tabular-nums text-[11px] font-semibold ${getToneClasses(sensitive.change)}`}>
                    {fmtPct(sensitive.changePct)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono tabular-nums text-lg font-bold text-[#F1F5F9]">
                    {fmtNumber(floatIdx.value)}
                  </p>
                  <p className={`font-mono tabular-nums text-[11px] font-semibold ${getToneClasses(floatIdx.change)}`}>
                    {fmtPct(floatIdx.changePct)}
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-[#121A2B] border border-[#1F2D46] rounded-xl p-4 flex flex-col justify-between">
              <p className="text-xs text-[#94A3B8] inline-flex items-center gap-1.5">
                <Banknote className="w-3.5 h-3.5 text-[#10B981]" />
                Total Turnover
                <InfoTip term="Turnover" text="Total Rupees traded across the loaded market sheet." />
              </p>
              <p className="font-mono tabular-nums text-xl font-bold text-[#F1F5F9] mt-1 truncate">
                {snapshot.indexData.totalTurnoverNpr}
              </p>
              <p className="font-mono tabular-nums text-[11px] text-[#64748B] mt-1 truncate">
                {snapshot.indexData.totalTradedShares !== 'N/A'
                  ? `${snapshot.indexData.totalTradedShares} shares`
                  : `${totalLoaded} companies`}
              </p>
            </div>

            <div className="bg-[#121A2B] border border-[#1F2D46] rounded-xl p-4 flex flex-col justify-between gap-2">
              <p className="text-xs text-[#94A3B8] inline-flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-[#F59E0B]" />
                Market Breadth
              </p>
              <MarketBreadthBar
                advancers={breadth.adv}
                decliners={breadth.dec}
                unchanged={breadth.flat}
                subtitle={`${totalLoaded} tracked`}
              />
            </div>
          </section>

          {/* Compact Visual "At a Glance" Strip (replaces long prose wall) */}
          {plainSummary && (
            <section
              aria-label="Today at a Glance"
              className="bg-[#121A2B] border border-[#1F2D46] rounded-xl px-4 sm:px-5 py-3.5 grid grid-cols-1 md:grid-cols-3 gap-4 md:divide-x divide-[#1F2D46]"
            >
              <div className="flex items-start gap-3">
                <span
                  className={`mt-0.5 p-1.5 rounded-lg shrink-0 ${
                    plainSummary.moodTone === 'up'
                      ? 'bg-[#10B981]/14 text-[#34D399]'
                      : plainSummary.moodTone === 'down'
                        ? 'bg-[#F43F5E]/14 text-[#FB7185]'
                        : 'bg-[#1D2942] text-[#94A3B8]'
                  }`}
                >
                  {plainSummary.moodTone === 'up' ? (
                    <TrendingUp className="w-4 h-4" />
                  ) : (
                    <TrendingDown className="w-4 h-4" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#64748B]">Overall Mood</p>
                  <p className="text-xs sm:text-[13px] font-medium text-[#F1F5F9] leading-snug mt-0.5">
                    {plainSummary.overallMood}
                  </p>
                </div>
              </div>

              <div className="md:pl-4">
                <p className="text-[11px] font-medium text-[#64748B]">{plainSummary.expectHeading}</p>
                <p className="text-xs sm:text-[13px] text-[#CBD5E1] leading-snug mt-0.5">
                  {plainSummary.whatToExpect}
                </p>
              </div>

              <div className="md:pl-4">
                <p className="text-[11px] font-medium text-[#64748B]">Quick Takeaway</p>
                <p className="text-xs sm:text-[13px] text-[#94A3B8] leading-snug mt-0.5">
                  {plainSummary.simpleTakeaway}
                </p>
              </div>
            </section>
          )}

          {/* Focal Split: Index Chart + Daily Estimate */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-7 bg-[#121A2B] border border-[#1F2D46] rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-[#F1F5F9]">
                    NEPSE Market Path
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Recent trend &amp; next likely range
                    {nepse.high && nepse.low
                      ? ` · Day: ${fmtNumber(nepse.low)}–${fmtNumber(nepse.high)}`
                      : ''}
                  </p>
                </div>

                <div className="flex items-center gap-1 p-1 bg-[#0B101B] border border-[#1F2D46] rounded-lg">
                  <button
                    type="button"
                    onClick={() => setChartMode('simple')}
                    className={`px-3 py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      chartMode === 'simple'
                        ? 'bg-[#1D2942] text-[#F1F5F9]'
                        : 'text-[#64748B] hover:text-[#CBD5E1]'
                    }`}
                  >
                    Simple Line
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode('detailed')}
                    className={`px-3 py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      chartMode === 'detailed'
                        ? 'bg-[#1D2942] text-[#F1F5F9]'
                        : 'text-[#64748B] hover:text-[#CBD5E1]'
                    }`}
                  >
                    Detailed
                  </button>
                </div>
              </div>

              <ForecastChart
                points={snapshot.indexHistory.map((p) => ({ date: p.date, value: p.value }))}
                forecast={snapshot.dailyForecast}
                label="NEPSE"
                height={275}
                mode={chartMode}
              />

              <p className="text-xs text-[#94A3B8] leading-snug border-t border-[#1F2D46] pt-3">
                {snapshot.marketSummary}
              </p>
            </div>

            <div className="lg:col-span-5 flex flex-col">
              <ForecastCard
                title={
                  session.isTradingWindow
                    ? "Today's NEPSE Range"
                    : 'Next Session Range'
                }
                currentValue={nepse.value}
                forecast={snapshot.dailyForecast}
              />
            </div>
          </section>

          {/* Interactive Sector Heat Tiles */}
          <SectorHeatGrid
            stocks={snapshot.stocks}
            activeSector={activeSector}
            onSelectSector={(sector) => {
              setActiveSector(sector);
              setShowAllRows(false);
            }}
          />

          {/* Top 5 Gainers & Top 5 Losers with Inline Sparklines & Range Bars */}
          <section aria-label="Top Gainers and Top Losers" className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            <div className="bg-[#121A2B] border border-[#1F2D46] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#1F2D46] flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#F1F5F9] inline-flex items-center gap-1.5">
                  <ArrowUpRight className="w-4 h-4 text-[#10B981]" />
                  Top 5 Gainers
                </h3>
                <span className="text-[11px] text-[#64748B]">By % Change</span>
              </div>
              <div className="divide-y divide-[#1F2D46]">
                {topGainers.map((s) => {
                  const shortName = getShortCompanyName(s.symbol, s.companyName);
                  return (
                    <button
                      key={`g-${s.symbol}`}
                      type="button"
                      onClick={() => onSelectCompany(s.symbol)}
                      title={`${s.symbol} — ${s.companyName}`}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#172136] transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <CompanyBadge symbol={s.symbol} companyName={s.companyName} sector={s.sector} size="md" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#34D399]">{s.symbol}</span>
                            <span className="text-[11px] text-[#94A3B8] truncate">
                              {shortName !== s.symbol ? shortName : s.sector}
                            </span>
                          </div>
                          <div className="mt-1.5 hidden sm:block max-w-[140px]">
                            <SessionRangeBar
                              low={s.low}
                              high={s.high}
                              ltp={s.ltp}
                              previousClose={s.previousClose}
                              hasIntradayRange={s.hasIntradayRange}
                              compact
                            />
                          </div>
                        </div>
                      </div>
                      <MiniSparkline values={stockSparkValues(s)} positive width={56} height={22} className="hidden sm:block" />
                      <div className="flex flex-col items-end font-mono tabular-nums text-xs shrink-0">
                        <span className="text-[#F1F5F9] font-semibold">Rs. {fmtNumber(s.ltp)}</span>
                        <span className="font-bold text-[#34D399]">{fmtPct(s.changePct)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bg-[#121A2B] border border-[#1F2D46] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#1F2D46] flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#F1F5F9] inline-flex items-center gap-1.5">
                  <ArrowDownRight className="w-4 h-4 text-[#F43F5E]" />
                  Top 5 Losers
                </h3>
                <span className="text-[11px] text-[#64748B]">By % Change</span>
              </div>
              <div className="divide-y divide-[#1F2D46]">
                {topLosers.map((s) => {
                  const shortName = getShortCompanyName(s.symbol, s.companyName);
                  return (
                    <button
                      key={`l-${s.symbol}`}
                      type="button"
                      onClick={() => onSelectCompany(s.symbol)}
                      title={`${s.symbol} — ${s.companyName}`}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#172136] transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <CompanyBadge symbol={s.symbol} companyName={s.companyName} sector={s.sector} size="md" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#FB7185]">{s.symbol}</span>
                            <span className="text-[11px] text-[#94A3B8] truncate">
                              {shortName !== s.symbol ? shortName : s.sector}
                            </span>
                          </div>
                          <div className="mt-1.5 hidden sm:block max-w-[140px]">
                            <SessionRangeBar
                              low={s.low}
                              high={s.high}
                              ltp={s.ltp}
                              previousClose={s.previousClose}
                              hasIntradayRange={s.hasIntradayRange}
                              compact
                            />
                          </div>
                        </div>
                      </div>
                      <MiniSparkline values={stockSparkValues(s)} positive={false} width={56} height={22} className="hidden sm:block" />
                      <div className="flex flex-col items-end font-mono tabular-nums text-xs shrink-0">
                        <span className="text-[#F1F5F9] font-semibold">Rs. {fmtNumber(s.ltp)}</span>
                        <span className="font-bold text-[#FB7185]">{fmtPct(s.changePct)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Full-Width Market Sheet: Desktop/Tablet Table + Mobile Stacked Cards */}
          <section className="bg-[#121A2B] border border-[#1F2D46] rounded-xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-[#1F2D46] space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <h2 className="text-base sm:text-lg font-bold text-[#F1F5F9]">
                      {session.isTradingWindow ? 'Live Sharemarket Sheet' : 'Market Sheet'}
                    </h2>
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#22D3EE]">
                      {totalLoaded} {totalLoaded === 1 ? 'company' : 'companies'} loaded
                    </span>
                  </div>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Live <span className="font-mono text-[#94A3B8]">localhost:8080</span> sync with offline save · CSV/JSON import supported
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => saveShowLogosPref(!showLogos)}
                    aria-pressed={showLogos}
                    className={`inline-flex items-center gap-1.5 h-10 px-3 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      showLogos
                        ? 'bg-[#10B981]/12 border-[#10B981]/35 text-[#34D399]'
                        : 'bg-[#0B101B] border-[#1F2D46] text-[#94A3B8] hover:text-[#F1F5F9]'
                    }`}
                  >
                    <span>Show Logos</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLogoModalOpen(true)}
                    title="Manage Logo Pack, upload PNG/SVG files, or download starter JSON"
                    className="inline-flex items-center gap-1.5 h-10 px-3 text-xs font-semibold bg-[#182238] border border-[#2E4163] text-[#CBD5E1] hover:border-[#34D399]/50 hover:text-[#F1F5F9] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-[#34D399]" />
                    <span>
                      Logo Pack:{' '}
                      <span className="font-mono tabular-nums text-[#34D399]">
                        {logoStats.loadedCount}/{logoStats.totalCount}
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setImportOpen(true)}
                    className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs sm:text-sm font-medium bg-[#182238] border border-[#2E4163] text-[#F1F5F9] hover:border-[#22D3EE]/50 hover:text-[#67E8F9] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-[#22D3EE]" />
                    <span>Import / Paste</span>
                  </button>

                  <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1 sm:flex-initial">
                    <div className="relative flex-1 sm:w-64">
                      <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search ticker, name, signal..."
                        className="w-full h-10 pl-9 pr-3 text-sm bg-[#0B101B] border border-[#1F2D46] rounded-lg text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#10B981] transition-colors"
                      />
                    </div>
                    {isCustomTickerSearch && (
                      <button
                        type="submit"
                        className="h-10 px-3.5 text-xs font-semibold bg-[#10B981] text-[#06131C] rounded-lg hover:bg-[#34D399] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Open {searchQuery.trim().toUpperCase()}
                      </button>
                    )}
                  </form>
                </div>
              </div>

              {/* Iconic Signal Filter Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Signal filters">
                  {SIGNAL_FILTERS.map((f) => {
                    const active = signalFilter === f.id;
                    const count = signalCounts[f.id];
                    const FilterIcon = f.icon;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          setSignalFilter(f.id);
                          setShowAllRows(false);
                        }}
                        className={`inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-[#10B981] text-[#06131C] border-[#10B981]'
                            : 'bg-[#0B101B] text-[#CBD5E1] border-[#1F2D46] hover:border-[#2E4163]'
                        }`}
                      >
                        {FilterIcon && <FilterIcon className="w-3.5 h-3.5" />}
                        <span>{f.label}</span>
                        <span className={`font-mono tabular-nums ${active ? 'text-[#06131C]/80' : 'text-[#64748B]'}`}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[#64748B]">
                  Educational signals only — not guaranteed Buy/Sell advice.
                </p>
              </div>

              {/* Sector segmented strip */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {SECTOR_FILTERS.map((sector) => {
                  const active = activeSector === sector;
                  return (
                    <button
                      key={sector}
                      type="button"
                      onClick={() => {
                        setActiveSector(sector);
                        setShowAllRows(false);
                      }}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1D2942] text-[#22D3EE] border border-[#22D3EE]/35'
                          : 'bg-[#0B101B]/70 text-[#94A3B8] border border-transparent hover:text-[#F1F5F9] hover:bg-[#172136]'
                      }`}
                    >
                      {sector}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Mobile Stacked Card Layout (< sm) */}
            <div className="sm:hidden divide-y divide-[#1F2D46]">
              {displayedItems.map(({ stock, signal }) => {
                const isWatched = watchlist.includes(stock.symbol);
                const shortName = getShortCompanyName(stock.symbol, stock.companyName);
                return (
                  <div
                    key={`m-${stock.symbol}`}
                    onClick={() => onSelectCompany(stock.symbol)}
                    className="p-4 active:bg-[#172136] transition-colors cursor-pointer space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleWatchlist(stock.symbol);
                          }}
                          aria-label={isWatched ? `Remove ${stock.symbol} from watchlist` : `Add ${stock.symbol} to watchlist`}
                          className="p-1.5 -ml-1.5 rounded-md text-[#64748B] shrink-0"
                        >
                          <Star className={`w-4 h-4 ${isWatched ? 'fill-[#F59E0B] text-[#F59E0B]' : ''}`} />
                        </button>
                        <CompanyBadge symbol={stock.symbol} companyName={stock.companyName} sector={stock.sector} size="md" />
                        <div className="min-w-0" title={stock.companyName}>
                          <div className="font-mono text-sm font-bold text-[#F1F5F9]">{stock.symbol}</div>
                          <div className="text-[11px] text-[#94A3B8] truncate max-w-[165px]">
                            {shortName}
                          </div>
                        </div>
                      </div>

                      <div className="text-right font-mono tabular-nums shrink-0">
                        <div className="text-sm font-bold text-[#F1F5F9]">Rs. {fmtNumber(stock.ltp)}</div>
                        <div className={`text-xs font-semibold ${getToneClasses(stock.changePct)}`}>
                          {fmtPct(stock.changePct)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-1">
                      <div className="flex-1 max-w-[130px]">
                        <SessionRangeBar
                          low={stock.low}
                          high={stock.high}
                          ltp={stock.ltp}
                          previousClose={stock.previousClose}
                          hasIntradayRange={stock.hasIntradayRange}
                        />
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#94A3B8] text-right">
                        <span>P {fmtNumber(stock.previousClose ?? stock.open, 0)}</span>
                        <span className="mx-1 text-[#2E4163]">·</span>
                        <span>Q {fmtCompactVolume(stock.volume)}</span>
                      </div>
                      <SignalBadge signal={signal} showWhyToggle />
                    </div>
                  </div>
                );
              })}

              {displayedItems.length === 0 && (
                <div className="py-10 px-6 text-center text-sm text-[#94A3B8]">
                  <p>No companies match this filter.</p>
                </div>
              )}
            </div>

            {/* Tablet scroll hint */}
            <div className="hidden sm:flex lg:hidden items-center justify-end gap-1.5 px-4 py-1.5 text-[11px] text-[#64748B] bg-[#0B101B]/50 border-b border-[#1F2D46]">
              <span>Scroll horizontally for all columns</span>
              <ChevronsRight className="w-3.5 h-3.5 text-[#22D3EE]" />
            </div>

            {/* Desktop & Tablet High-Contrast Table (>= sm) */}
            <div className="hidden sm:block overflow-x-auto desk-scroll">
              <table className="w-full text-left border-collapse min-w-[1040px]">
                <thead>
                  <tr className="border-b border-[#1F2D46] bg-[#0F172A]/80 text-[11px] font-semibold text-[#94A3B8]">
                    <th className="py-3 pl-4 pr-2 w-10" aria-label="Watchlist" />
                    <th className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => handleSort('symbol')}
                        className="inline-flex items-center gap-1 hover:text-[#F1F5F9] cursor-pointer whitespace-nowrap"
                      >
                        Symbol / Company {renderSortIcon('symbol')}
                      </button>
                    </th>
                    <th className="py-3 px-3">Sector</th>
                    <th className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort('ltp')}
                        className="inline-flex items-center gap-1 hover:text-[#F1F5F9] cursor-pointer whitespace-nowrap"
                      >
                        LTP {renderSortIcon('ltp')}
                      </button>
                    </th>
                    <th className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort('changePct')}
                        className="inline-flex items-center gap-1 hover:text-[#F1F5F9] cursor-pointer whitespace-nowrap"
                      >
                        % Change {renderSortIcon('changePct')}
                      </button>
                    </th>
                    <th className="py-3 px-3 text-center">Session Range</th>
                    <th className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort('previousClose')}
                        className="inline-flex items-center gap-1 hover:text-[#F1F5F9] cursor-pointer whitespace-nowrap"
                      >
                        Prev Close {renderSortIcon('previousClose')}
                      </button>
                    </th>
                    <th className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort('closePrice')}
                        className="inline-flex items-center gap-1 hover:text-[#F1F5F9] cursor-pointer whitespace-nowrap"
                      >
                        Close {renderSortIcon('closePrice')}
                      </button>
                    </th>
                    <th className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort('volume')}
                        className="inline-flex items-center gap-1 hover:text-[#F1F5F9] cursor-pointer whitespace-nowrap"
                      >
                        Qty {renderSortIcon('volume')}
                      </button>
                    </th>
                    <th className="py-3 pl-3 pr-4 text-right">
                      Signal
                      <InfoTip
                        term="Rule-Based Verdict"
                        text="Calculated locally in JavaScript. Click 'Why' beside any badge for details."
                      />
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1F2D46] text-[13px]">
                  {displayedItems.map(({ stock, signal }) => {
                    const isWatched = watchlist.includes(stock.symbol);
                    const shortName = getShortCompanyName(stock.symbol, stock.companyName);
                    return (
                      <tr
                        key={stock.symbol}
                        onClick={() => onSelectCompany(stock.symbol)}
                        className="h-[52px] hover:bg-[#172136] transition-colors cursor-pointer group"
                      >
                        <td
                          className="pl-4 pr-2"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleWatchlist(stock.symbol);
                          }}
                        >
                          <button
                            type="button"
                            aria-label={isWatched ? `Remove ${stock.symbol} from watchlist` : `Add ${stock.symbol} to watchlist`}
                            className="p-1.5 rounded-md hover:bg-[#1D2942] transition-colors cursor-pointer"
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${
                                isWatched
                                  ? 'fill-[#F59E0B] text-[#F59E0B]'
                                  : 'text-[#64748B] group-hover:text-[#94A3B8]'
                              }`}
                            />
                          </button>
                        </td>
                        <td className="px-3" title={`${stock.symbol} — ${stock.companyName}`}>
                          <div className="flex items-center gap-2.5 min-w-0">
                            <CompanyBadge symbol={stock.symbol} companyName={stock.companyName} sector={stock.sector} size="md" />
                            <div className="min-w-0">
                              <div className="font-mono font-bold text-[#F1F5F9] group-hover:text-[#22D3EE] transition-colors">
                                {stock.symbol}
                              </div>
                              <div className="text-[11px] text-[#94A3B8] truncate max-w-[185px]">
                                {shortName}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 text-xs text-[#94A3B8] whitespace-nowrap">
                          {stock.sector}
                        </td>
                        <td className="px-3 text-right font-mono tabular-nums font-semibold text-[#F1F5F9]">
                          {fmtNumber(stock.ltp)}
                        </td>
                        <td className={`px-3 text-right font-mono tabular-nums font-bold ${getToneClasses(stock.changePct)}`}>
                          {fmtPct(stock.changePct)}
                        </td>
                        <td className="px-3 w-32">
                          <SessionRangeBar
                            low={stock.low}
                            high={stock.high}
                            ltp={stock.ltp}
                            previousClose={stock.previousClose}
                            hasIntradayRange={stock.hasIntradayRange}
                          />
                        </td>
                        <td className="px-3 text-right font-mono tabular-nums text-xs text-[#94A3B8] whitespace-nowrap">
                          {fmtNumber(stock.previousClose ?? stock.open)}
                        </td>
                        <td className="px-3 text-right font-mono tabular-nums text-xs text-[#CBD5E1] whitespace-nowrap">
                          {fmtNumber(stock.closePrice ?? stock.ltp)}
                        </td>
                        <td className="px-3 text-right font-mono tabular-nums text-xs text-[#94A3B8]">
                          {fmtVolume(stock.volume)}
                        </td>
                        <td className="pl-3 pr-4 text-right whitespace-nowrap">
                          <SignalBadge signal={signal} showWhyToggle />
                        </td>
                      </tr>
                    );
                  })}

                  {displayedItems.length === 0 && (
                    <tr>
                      <td colSpan={10} className="py-10 px-6 text-center text-sm text-[#94A3B8]">
                        <p>No companies match this filter right now.</p>
                        {isCustomTickerSearch && (
                          <button
                            type="button"
                            onClick={() => onSelectCompany(searchQuery.trim().toUpperCase())}
                            className="mt-3 px-4 py-2 text-xs font-semibold text-[#06131C] bg-[#10B981] rounded-lg hover:bg-[#34D399] cursor-pointer"
                          >
                            Open {searchQuery.trim().toUpperCase()}
                          </button>
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {filteredItems.length > INITIAL_PAGE_SIZE && (
              <div className="px-5 py-3 border-t border-[#1F2D46] bg-[#0F172A]/60 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="text-[#94A3B8]">
                  Showing <strong className="text-[#F1F5F9] font-mono tabular-nums">{displayedItems.length}</strong> of{' '}
                  <strong className="text-[#F1F5F9] font-mono tabular-nums">{filteredItems.length}</strong> matching companies
                </span>
                <button
                  type="button"
                  onClick={() => setShowAllRows((v) => !v)}
                  className="font-semibold text-[#22D3EE] hover:text-[#67E8F9] hover:underline cursor-pointer"
                >
                  {showAllRows ? `Show first ${INITIAL_PAGE_SIZE}` : `Show all ${filteredItems.length} companies`}
                </button>
              </div>
            )}

            <div className="px-5 pb-4">
              <SourcesList sources={snapshot.sources} label="Market Data Sources" />
              <p className="text-[11px] text-[#64748B] mt-3">
                All signals, sector tiles, and outlook ranges are educational summaries calculated locally in JavaScript—not guaranteed Buy/Sell advice.
              </p>
            </div>
          </section>
        </>
      )}

      <MarketSheetImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        onImport={onImportSheet}
      />

      <LogoManagerModal
        isOpen={logoModalOpen}
        onClose={() => setLogoModalOpen(false)}
        companySymbols={companySymbols}
      />
    </div>
  );
}
