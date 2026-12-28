import {
  AlertCircle,
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  RefreshCw,
  Search,
  Star,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { CompanyAnalysis, MarketSessionStatus } from '../types/market.ts';
import { getShortCompanyName } from '../utils/companyDisplay.ts';
import { fmtNumber, fmtPct, fmtSigned, fmtVolume, getToneClasses } from '../utils/format.ts';
import { buildCompanyPriceStory, computeSimpleVerdict } from '../utils/plainEnglish.ts';
import { AIForecastBrief } from './AIForecastBrief.tsx';
import { CompanyBadge } from './CompanyBadge.tsx';
import { type ChartViewMode, ForecastChart } from './ForecastChart.tsx';
import { InfoTip } from './InfoTip.tsx';
import { SessionRangeBar } from './MarketVisuals.tsx';
import { SessionBanner } from './SessionBanner.tsx';
import { SourcesList } from './SourcesList.tsx';

type Timeframe = '1W' | '1M' | '3M' | '6M' | '1Y';

const TIMEFRAMES: Timeframe[] = ['1W', '1M', '3M', '6M', '1Y'];
const POPULAR_TICKERS = ['NABIL', 'NICA', 'UPPER', 'CHCL', 'SHIVM', 'HDL', 'GBIME'];

interface CompanyAnalysisViewProps {
  session: MarketSessionStatus;
  selectedSymbol: string;
  analysis: CompanyAnalysis | null;
  isLoading: boolean;
  error: string | null;
  fallbackNotice: string | null;
  recentSearches: string[];
  watchlist: string[];
  onSelectSymbol: (symbol: string) => void;
  onAnalyzeLive: (symbol: string) => void;
  onToggleWatchlist: (symbol: string) => void;
  onBackToMarket: () => void;
}

export function CompanyAnalysisView({
  session,
  selectedSymbol,
  analysis,
  isLoading,
  error,
  fallbackNotice,
  recentSearches,
  watchlist,
  onSelectSymbol,
  onAnalyzeLive,
  onToggleWatchlist,
  onBackToMarket,
}: CompanyAnalysisViewProps) {
  const [inputSymbol, setInputSymbol] = useState(selectedSymbol || '');
  const [timeframe, setTimeframe] = useState<Timeframe>('1Y');
  const [chartMode, setChartMode] = useState<ChartViewMode>('simple');

  useEffect(() => {
    if (selectedSymbol) {
      setInputSymbol(selectedSymbol);
    }
  }, [selectedSymbol]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inputSymbol.trim().toUpperCase();
    if (!clean) return;
    onAnalyzeLive(clean);
  };

  const quickSelect = (sym: string) => {
    setInputSymbol(sym);
    onSelectSymbol(sym);
  };

  const slicedHistory = useMemo(() => {
    const series = analysis?.historicalSeries ?? [];
    if (series.length <= 2) return series;
    const total = series.length;
    if (timeframe === '1Y') return series;
    if (timeframe === '6M') return series.slice(Math.max(0, total - Math.ceil(total * 0.65)));
    if (timeframe === '3M') return series.slice(Math.max(0, total - Math.max(5, Math.ceil(total * 0.45))));
    if (timeframe === '1M') return series.slice(Math.max(0, total - Math.min(total, 5)));
    return series.slice(Math.max(0, total - Math.min(total, 3)));
  }, [analysis, timeframe]);

  const periodStats = useMemo(() => {
    if (slicedHistory.length < 2) return null;
    const first = slicedHistory[0].close;
    const last = slicedHistory[slicedHistory.length - 1].close;
    const changePct = first > 0 ? ((last - first) / first) * 100 : 0;
    const highs = slicedHistory.map((p) => p.close);
    return {
      changePct,
      periodHigh: Math.max(...highs),
      periodLow: Math.min(...highs),
    };
  }, [slicedHistory]);

  const isWatched = analysis ? watchlist.includes(analysis.symbol) : false;
  const verdict = analysis ? computeSimpleVerdict(analysis) : null;
  const priceStory = analysis ? buildCompanyPriceStory(analysis, session.isTradingWindow) : null;

  return (
    <div className="space-y-6">
      <SessionBanner
        session={session}
        fetchedAt={analysis?.fetchedAt}
        asOfDateLabel={analysis?.asOfDateLabel}
        sourceStatus={analysis?.sourceStatus}
      />

      {/* Search Bar & Ticker Quick-Picks */}
      <section className="bg-[#121A2B] border border-[#1F2D46] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToMarket}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Market Sheet
            </button>
            <span aria-hidden="true" className="text-[#2E4163]">/</span>
            <h1 className="text-base sm:text-xl font-bold text-[#F1F5F9]">
              Company History &amp; Forecast
            </h1>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={inputSymbol}
              onChange={(e) => setInputSymbol(e.target.value.toUpperCase())}
              placeholder="Enter any NEPSE ticker (e.g., NABIL, UPPER, SHIVM, HDL)..."
              className="w-full h-11 pl-9 pr-3 text-sm font-mono uppercase bg-[#0B101B] border border-[#1F2D46] rounded-lg text-[#F1F5F9] placeholder:font-sans placeholder:normal-case placeholder:text-[#64748B] focus:border-[#10B981] transition-colors"
            />
          </div>
          <button
            type="submit"
            disabled={isLoading || !inputSymbol.trim()}
            className="h-11 px-5 text-sm font-semibold text-[#06131C] bg-gradient-to-r from-[#10B981] to-[#22D3EE] hover:from-[#34D399] hover:to-[#67E8F9] disabled:opacity-60 rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isLoading ? 'Analyzing...' : 'Analyze with AI'}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-[#64748B]">
          {recentSearches.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-medium text-[#94A3B8]">Recent:</span>
              {recentSearches.slice(0, 5).map((sym) => (
                <button
                  key={`rec-${sym}`}
                  type="button"
                  onClick={() => quickSelect(sym)}
                  className={`font-mono px-2 py-0.5 rounded-md border text-xs transition-colors cursor-pointer ${
                    analysis?.symbol === sym
                      ? 'border-[#10B981]/50 bg-[#10B981]/14 text-[#34D399] font-semibold'
                      : 'border-[#1F2D46] bg-[#0B101B] text-[#CBD5E1] hover:border-[#2E4163]'
                  }`}
                >
                  {sym}
                </button>
              ))}
              <span aria-hidden="true" className="text-[#2E4163] mx-1">·</span>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-[#94A3B8]">Popular:</span>
            {POPULAR_TICKERS.slice(0, 7).map((sym) => (
              <button
                key={`pop-${sym}`}
                type="button"
                onClick={() => quickSelect(sym)}
                className="font-mono font-semibold text-[#22D3EE] hover:text-[#67E8F9] hover:underline cursor-pointer"
              >
                {sym}
              </button>
            ))}
          </div>
        </div>
      </section>

      {fallbackNotice && (
        <div
          role="status"
          className="bg-[#F59E0B]/10 border border-[#F59E0B]/30 rounded-lg px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-[#FCD34D]"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0 text-[#F59E0B]" />
            <span className="truncate font-medium">{fallbackNotice}</span>
          </div>
          {selectedSymbol && (
            <button
              type="button"
              disabled={isLoading}
              onClick={() => onAnalyzeLive(selectedSymbol)}
              className="text-xs font-semibold text-[#FDE68A] underline hover:text-white disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isLoading ? 'Checking...' : 'Retry'}
            </button>
          )}
        </div>
      )}

      {error && !fallbackNotice && (
        <div
          role="alert"
          className="bg-[#F43F5E]/10 border border-[#F43F5E]/30 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-[#FDA4AF]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-[#F43F5E]" />
            <div>
              <p className="font-medium">{error}</p>
              {analysis && (
                <p className="text-xs text-[#FB7185] mt-0.5">
                  Showing your cached snapshot for {analysis.symbol}.
                </p>
              )}
            </div>
          </div>
          {selectedSymbol && (
            <button
              type="button"
              onClick={() => onAnalyzeLive(selectedSymbol)}
              className="px-3 py-1.5 text-xs font-semibold bg-[#182238] border border-[#F43F5E]/40 text-[#FDA4AF] hover:bg-[#F43F5E]/20 rounded-md cursor-pointer"
            >
              Retry Lookup
            </button>
          )}
        </div>
      )}

      {isLoading && !analysis && (
        <div className="space-y-5">
          <div className="bg-[#121A2B] border border-[#1F2D46] rounded-xl p-6 h-32 skeleton-pulse" />
          <div className="bg-[#121A2B] border border-[#1F2D46] rounded-xl p-6 h-80 skeleton-pulse" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-[#121A2B] border border-[#1F2D46] rounded-xl h-64 skeleton-pulse" />
            <div className="bg-[#121A2B] border border-[#1F2D46] rounded-xl h-64 skeleton-pulse" />
          </div>
        </div>
      )}

      {!analysis && !isLoading && !error && (
        <div className="bg-[#121A2B] border border-[#1F2D46] rounded-xl p-10 text-center max-w-xl mx-auto">
          <h2 className="text-lg font-bold text-[#F1F5F9]">Search any NEPSE company</h2>
          <p className="text-sm text-[#94A3B8] mt-2 leading-relaxed">
            Type a ticker like <span className="font-mono font-semibold text-[#F1F5F9]">NABIL</span>,{' '}
            <span className="font-mono font-semibold text-[#F1F5F9]">UPPER</span>, or{' '}
            <span className="font-mono font-semibold text-[#F1F5F9]">SHIVM</span> above to view its chart, swings, and expected price range.
          </p>
          <div className="flex flex-wrap justify-center gap-2 mt-5">
            {POPULAR_TICKERS.slice(0, 6).map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => quickSelect(sym)}
                className="px-3.5 py-2 text-xs font-mono font-semibold border border-[#2E4163] bg-[#0B101B] text-[#CBD5E1] hover:border-[#22D3EE] hover:text-[#22D3EE] rounded-lg transition-colors cursor-pointer"
              >
                {sym}
              </button>
            ))}
          </div>
        </div>
      )}

      {analysis && (
        <>
          {/* Company Header */}
          <section className="bg-[#121A2B] border border-[#1F2D46] rounded-xl p-5 sm:p-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#64748B]">
                  <span className="font-medium text-[#94A3B8]">{analysis.sector}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">NEPSE:{analysis.symbol}</span>
                  <span aria-hidden="true">·</span>
                  <span>{analysis.asOfDateLabel}</span>
                </div>
                <div className="flex flex-wrap items-center gap-3.5 mt-1.5">
                  <CompanyBadge
                    symbol={analysis.symbol}
                    companyName={analysis.companyName}
                    sector={analysis.sector}
                    size="lg"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-2xl sm:text-3xl font-extrabold text-[#F1F5F9] tracking-tight">
                        {getShortCompanyName(analysis.symbol, analysis.companyName)}
                      </h2>
                      {verdict && (
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 text-xs font-semibold border rounded-md whitespace-nowrap ${verdict.classes}`}
                        >
                          {verdict.label}
                        </span>
                      )}
                    </div>
                    {getShortCompanyName(analysis.symbol, analysis.companyName) !== analysis.companyName && (
                      <p className="text-xs text-[#64748B] mt-0.5">{analysis.companyName}</p>
                    )}
                  </div>
                </div>
                {verdict && <p className="text-xs text-[#94A3B8] mt-1">{verdict.caption}</p>}

                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 mt-3">
                  <span className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#F1F5F9]">
                    Rs. {fmtNumber(analysis.quote.ltp)}
                  </span>
                  <span
                    className={`font-mono tabular-nums text-sm font-bold inline-flex items-center gap-1 ${getToneClasses(
                      analysis.quote.change,
                    )}`}
                  >
                    {analysis.quote.change > 0 ? <ArrowUpRight className="w-4 h-4" /> : analysis.quote.change < 0 ? <ArrowDownRight className="w-4 h-4" /> : null}
                    {fmtSigned(analysis.quote.change)} ({fmtPct(analysis.quote.changePct)})
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleWatchlist(analysis.symbol)}
                  className={`inline-flex items-center gap-1.5 h-10 px-3.5 text-xs sm:text-sm font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    isWatched
                      ? 'bg-[#F59E0B]/14 border-[#F59E0B]/35 text-[#FBBF24]'
                      : 'bg-[#182238] border-[#2E4163] text-[#CBD5E1] hover:text-[#F1F5F9]'
                  }`}
                >
                  <Star className={`w-3.5 h-3.5 ${isWatched ? 'fill-[#F59E0B]' : ''}`} />
                  {isWatched ? 'Watching' : 'Watchlist'}
                </button>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => onAnalyzeLive(analysis.symbol)}
                  className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs sm:text-sm font-semibold rounded-lg border border-[#2E4163] bg-[#182238] text-[#F1F5F9] hover:border-[#22D3EE]/50 hover:text-[#22D3EE] disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                  {isLoading ? 'Updating...' : 'Live AI Refresh'}
                </button>
              </div>
            </div>

            {/* Key Facts + Visual Range Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-5 mt-5 border-t border-[#1F2D46] text-xs items-end">
              <div>
                <p className="text-[#94A3B8]">Prev Close / Open</p>
                <p className="font-mono tabular-nums text-sm font-semibold text-[#F1F5F9] mt-0.5">
                  {fmtNumber(analysis.quote.previousClose)} / {fmtNumber(analysis.quote.open)}
                </p>
              </div>
              <div>
                <p className="text-[#94A3B8] mb-1.5">Session Range</p>
                <SessionRangeBar
                  low={analysis.quote.low}
                  high={analysis.quote.high}
                  ltp={analysis.quote.ltp}
                  previousClose={analysis.quote.previousClose}
                />
              </div>
              <div>
                <p className="text-[#94A3B8]">Qty Traded</p>
                <p className="font-mono tabular-nums text-sm font-semibold text-[#F1F5F9] mt-0.5">
                  {fmtVolume(analysis.quote.volume)}
                </p>
              </div>
              <div>
                <p className="text-[#94A3B8]">
                  1Y Low–High
                  <InfoTip term="52-Week Range" text="Lowest and highest prices in the past year." />
                </p>
                <p className="font-mono tabular-nums text-sm font-semibold text-[#F1F5F9] mt-0.5">
                  {fmtNumber(analysis.stats52Week.low52w, 0)}–{fmtNumber(analysis.stats52Week.high52w, 0)}
                </p>
              </div>
              <div>
                <p className="text-[#94A3B8]">
                  EPS / P/E
                  <InfoTip term="EPS / P/E" text="Yearly profit per share and price-to-earnings ratio." />
                </p>
                <p className="font-mono tabular-nums text-sm font-semibold text-[#F1F5F9] mt-0.5">
                  {analysis.stats52Week.eps} / {analysis.stats52Week.peRatio}
                </p>
              </div>
              <div>
                <p className="text-[#94A3B8]">Book Value</p>
                <p className="font-mono tabular-nums text-sm font-semibold text-[#F1F5F9] mt-0.5">
                  {analysis.stats52Week.bookValue}
                </p>
              </div>
            </div>
          </section>

          {/* Compact 3-column Price Story */}
          {priceStory && (
            <section
              aria-label="Price Story"
              className="bg-[#121A2B] border border-[#1F2D46] rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4 md:divide-x divide-[#1F2D46]"
            >
              <div>
                <p className="text-[11px] font-semibold text-[#94A3B8]">Recent Move</p>
                <p className="text-xs sm:text-[13px] text-[#CBD5E1] mt-1 leading-relaxed">
                  {priceStory.happenedRecently}
                </p>
              </div>
              <div className="md:pl-4">
                <p className="text-[11px] font-semibold text-[#94A3B8]">Why It Moved</p>
                <p className="text-xs sm:text-[13px] text-[#CBD5E1] mt-1 leading-relaxed">
                  {priceStory.whyItMoved}
                </p>
              </div>
              <div className="md:pl-4">
                <p className="text-[11px] font-semibold text-[#22D3EE]">What Next</p>
                <p className="text-xs sm:text-[13px] font-medium text-[#F1F5F9] mt-1 leading-relaxed">
                  {priceStory.whatNext}
                </p>
              </div>
            </section>
          )}

          {/* Chart */}
          <section className="bg-[#121A2B] border border-[#1F2D46] rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-[#F1F5F9]">
                  Price Path &amp; Likely Range
                </h3>
                {periodStats && (
                  <p className="text-xs text-[#64748B] mt-0.5 font-mono tabular-nums">
                    {timeframe}:{' '}
                    <span className={getToneClasses(periodStats.changePct)}>
                      {fmtPct(periodStats.changePct)}
                    </span>
                    {' · '}Rs. {fmtNumber(periodStats.periodLow)}–{fmtNumber(periodStats.periodHigh)}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-[#0B101B] border border-[#1F2D46] rounded-lg">
                  <button
                    type="button"
                    onClick={() => setChartMode('simple')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      chartMode === 'simple' ? 'bg-[#1D2942] text-[#F1F5F9]' : 'text-[#64748B] hover:text-[#CBD5E1]'
                    }`}
                  >
                    Simple Line
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode('detailed')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      chartMode === 'detailed' ? 'bg-[#1D2942] text-[#F1F5F9]' : 'text-[#64748B] hover:text-[#CBD5E1]'
                    }`}
                  >
                    Detailed
                  </button>
                </div>

                <div className="flex items-center gap-1 p-1 bg-[#0B101B] border border-[#1F2D46] rounded-lg">
                  {TIMEFRAMES.map((tf) => (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => setTimeframe(tf)}
                      className={`px-2.5 py-1.5 text-xs font-mono font-semibold rounded-md transition-colors cursor-pointer ${
                        timeframe === tf ? 'bg-[#1D2942] text-[#22D3EE]' : 'text-[#64748B] hover:text-[#CBD5E1]'
                      }`}
                    >
                      {tf}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <ForecastChart
              points={slicedHistory.map((p) => ({ date: p.date, value: p.close, event: p.event }))}
              forecast={analysis.forecastToday}
              forecast5Day={analysis.forecast5Day}
              unitPrefix="Rs. "
              label={analysis.symbol}
              height={320}
              mode={chartMode}
            />

            <p className="text-xs text-[#64748B] border-t border-[#1F2D46] pt-3">
              {analysis.historyBasisNote}
            </p>
          </section>

          <AIForecastBrief
            analysis={analysis}
            isTradingWindow={session.isTradingWindow}
          />

          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-[#121A2B] border border-[#1F2D46] rounded-xl p-5">
              <h3 className="text-base sm:text-lg font-bold text-[#F1F5F9] mb-4">
                Recent Ups &amp; Downs
              </h3>
              {analysis.swingEvents.length === 0 ? (
                <p className="text-sm text-[#64748B]">No notable swing events returned.</p>
              ) : (
                <div className="divide-y divide-[#1F2D46]">
                  {analysis.swingEvents.map((ev, idx) => {
                    const isUp = ev.direction === 'Up';
                    const isDown = ev.direction === 'Down';
                    const tone = isUp
                      ? 'text-[#34D399]'
                      : isDown
                        ? 'text-[#FB7185]'
                        : 'text-[#FBBF24]';
                    const Icon = isUp ? ArrowUpRight : isDown ? ArrowDownRight : ArrowRight;
                    return (
                      <div key={idx} className="py-3.5 first:pt-0 last:pb-0 flex gap-3.5">
                        <div className={`mt-0.5 shrink-0 ${tone}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <p className="text-sm font-semibold text-[#F1F5F9]">{ev.title}</p>
                            <div className="flex items-center gap-2 text-xs font-mono tabular-nums whitespace-nowrap">
                              <span className={`font-semibold ${tone}`}>{ev.magnitudeLabel}</span>
                              <span className="text-[#2E4163]" aria-hidden="true">·</span>
                              <span className="text-[#64748B]">{ev.dateLabel}</span>
                            </div>
                          </div>
                          {ev.context && (
                            <p className="text-xs sm:text-[13px] text-[#94A3B8] mt-1 leading-relaxed">
                              {ev.context}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 bg-[#121A2B] border border-[#1F2D46] rounded-xl p-5 space-y-4">
              <h3 className="text-base sm:text-lg font-bold text-[#F1F5F9]">
                Fundamentals &amp; Dividends
              </h3>
              <p className="text-sm text-[#CBD5E1] leading-relaxed">
                {analysis.fundamentalsSummary}
              </p>
              <dl className="divide-y divide-[#1F2D46] text-xs pt-2">
                <div className="py-2.5 flex items-center justify-between gap-4">
                  <dt className="text-[#94A3B8]">Market Cap</dt>
                  <dd className="font-mono tabular-nums font-semibold text-[#F1F5F9] text-right">
                    {analysis.stats52Week.marketCapNpr}
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-4">
                  <dt className="text-[#94A3B8]">Recent Dividend</dt>
                  <dd className="font-semibold text-[#F1F5F9] text-right">
                    {analysis.stats52Week.recentDividend}
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-4">
                  <dt className="text-[#94A3B8]">Latest Turnover</dt>
                  <dd className="font-mono tabular-nums font-semibold text-[#F1F5F9] text-right">
                    {analysis.quote.turnoverNpr || 'See source'}
                  </dd>
                </div>
              </dl>
            </div>
          </section>

          <div className="bg-[#121A2B] border border-[#1F2D46] rounded-xl px-5 pb-4">
            <SourcesList sources={analysis.sources} label="Research Sources" />
            <p className="text-[11px] text-[#64748B] mt-3">
              Forecasts estimate probable price ranges for educational use and do not guarantee future performance.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
