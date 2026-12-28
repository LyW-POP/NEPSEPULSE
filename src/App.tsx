import { useCallback, useEffect, useState } from 'react';
import { CompanyAnalysisView } from './components/CompanyAnalysisView.tsx';
import { ForecastLogView } from './components/ForecastLogView.tsx';
import { MarketSheetView } from './components/MarketSheetView.tsx';
import { type AppView, TopBar } from './components/TopBar.tsx';
import { WatchlistView } from './components/WatchlistView.tsx';
import {
  buildCompanyFromStockRow,
  buildSeedCompanyAnalysis,
  buildSeedForecastLog,
  buildSeedMarketSnapshot,
} from './data/seedData.ts';
import type {
  CompanyAnalysis,
  MarketSessionStatus,
  MarketSnapshot,
  SavedForecastEntry,
  StockRow,
} from './types/market.ts';
import {
  buildCompanyLocalFallback,
} from './utils/localForecast.ts';
import {
  fetchLocalNepseTodayPrices,
  formatApiTimestampLabel,
} from './utils/localNepseApi.ts';
import { getNepseSessionStatus } from './utils/nepseSession.ts';
import {
  appendForecastLog,
  clearForecastLog,
  clearQuotaCooldown,
  getQuotaCooldownRemainingMs,
  loadCachedCompany,
  loadCachedMarketSnapshot,
  loadForecastLog,
  loadRecentSearches,
  loadWatchlist,
  markQuotaCooldown,
  pushRecentSearch,
  removeForecastLogEntry,
  saveCachedCompany,
  saveCachedMarketSnapshot,
  saveWatchlist,
} from './utils/storage.ts';

const LIVE_FETCH_TIMEOUT_MS = 5000;

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = LIVE_FETCH_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

function isQuotaOrRateLimitError(status: number, message: string, code?: string): boolean {
  const lower = message.toLowerCase();
  return (
    status === 429 ||
    code === 'RATE_LIMITED' ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('resource_exhausted') ||
    lower.includes('429')
  );
}

function getInitialSnapshot(): MarketSnapshot {
  const cached = loadCachedMarketSnapshot();
  if (cached && cached.stocks.length > 0) {
    return {
      ...cached,
      sourceStatus:
        cached.sourceStatus === 'live-grounded' || cached.sourceStatus === 'local-api'
          ? 'cached'
          : cached.sourceStatus,
    };
  }
  return buildSeedMarketSnapshot();
}

function buildSnapshotFromStocks(
  baseSnap: MarketSnapshot,
  stocks: StockRow[],
  sourceStatus: MarketSnapshot['sourceStatus'],
  asOfDateLabel: string,
  fetchedAt: string,
  summaryText: string,
): MarketSnapshot {
  const advancers = stocks.filter((s) => s.changePct > 0).length;
  const decliners = stocks.filter((s) => s.changePct < 0).length;
  const unchanged = stocks.filter((s) => s.changePct === 0).length;
  const totalShares = stocks.reduce((acc, s) => acc + (s.volume || 0), 0);
  const totalTurnover = stocks.reduce((acc, s) => acc + (s.turnover ?? s.volume * s.ltp), 0);
  const turnoverBillion = totalTurnover / 1_000_000_000;
  const turnoverText =
    turnoverBillion >= 0.05
      ? `Rs. ${turnoverBillion.toFixed(2)} Billion`
      : baseSnap.indexData.totalTurnoverNpr;

  return {
    ...baseSnap,
    fetchedAt,
    asOfDateLabel,
    sourceStatus,
    stocks,
    indexData: {
      ...baseSnap.indexData,
      advancers,
      decliners,
      unchanged,
      totalTradedShares:
        totalShares > 0
          ? totalShares.toLocaleString('en-US')
          : baseSnap.indexData.totalTradedShares,
      totalTurnoverNpr: turnoverText,
    },
    marketSummary: summaryText,
  };
}

function getInitialCompany(symbol: string, isTradingWindow: boolean): CompanyAnalysis | null {
  const cached = loadCachedCompany(symbol);
  if (cached) {
    return {
      ...cached,
      sourceStatus: cached.sourceStatus === 'live-grounded' ? 'cached' : cached.sourceStatus,
    };
  }
  return buildSeedCompanyAnalysis(symbol, isTradingWindow);
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('market');
  const [session, setSession] = useState<MarketSessionStatus>(() => getNepseSessionStatus());

  // Instant zero-API startup: localStorage cache if available, otherwise built-in NEPSE seed data
  const [snapshot, setSnapshot] = useState<MarketSnapshot>(() => getInitialSnapshot());
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [marketFallbackNotice, setMarketFallbackNotice] = useState<string | null>(null);

  const [selectedSymbol, setSelectedSymbol] = useState<string>('NABIL');
  const [companyAnalysis, setCompanyAnalysis] = useState<CompanyAnalysis | null>(() =>
    getInitialCompany('NABIL', getNepseSessionStatus().isTradingWindow),
  );
  const [companyLoading, setCompanyLoading] = useState(false);
  const [companyError, setCompanyError] = useState<string | null>(null);
  const [companyFallbackNotice, setCompanyFallbackNotice] = useState<string | null>(null);

  const [watchlist, setWatchlist] = useState<string[]>(() => loadWatchlist());
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());
  const [forecastLog, setForecastLog] = useState<SavedForecastEntry[]>(() => {
    const saved = loadForecastLog();
    if (saved.length > 0) return saved;
    return buildSeedForecastLog(getInitialSnapshot());
  });

  // Tick real Nepal Standard Time (NPT) clock locally every second
  useEffect(() => {
    const timer = window.setInterval(() => {
      setSession(getNepseSessionStatus());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Silently sync with local NEPSE API (localhost:8080 via proxy) on initial mount
  useEffect(() => {
    let active = true;
    void fetchLocalNepseTodayPrices(3000).then((result) => {
      if (!active || !result.ok) return;
      const fetchedAt = result.timestamp ?? new Date().toISOString();
      const label = formatApiTimestampLabel(fetchedAt);
      const adv = result.stocks.filter((s) => s.changePct > 0).length;
      const dec = result.stocks.filter((s) => s.changePct < 0).length;
      const flat = result.stocks.filter((s) => s.changePct === 0).length;

      setSnapshot((prev) => {
        const updated = buildSnapshotFromStocks(
          prev,
          result.stocks,
          'local-api',
          label,
          fetchedAt,
          `Loaded ${result.stocks.length} companies from localhost:8080: ${adv} up, ${dec} down, and ${flat} flat. Top gainers, losers, signals, and After-Hours Outlook updated locally.`,
        );
        saveCachedMarketSnapshot(updated);
        return updated;
      });
      setMarketError(null);
      setMarketFallbackNotice(null);
    });
    return () => {
      active = false;
    };
  }, []);

  /**
   * Fetches all NEPSE today-price rows from the proxied local API
   * (`/nepse-api/api/v1/market/today-price` -> `http://localhost:8080/api/v1/market/today-price`).
   * Saves the full list to localStorage and computes gainers/losers/signals/outlook purely in JS (zero AI quota calls).
   */
  const refreshLiveMarket = useCallback(async () => {
    const activeSession = getNepseSessionStatus();
    setSession(activeSession);
    setMarketLoading(true);
    setMarketError(null);
    setMarketFallbackNotice(null);

    try {
      const result = await fetchLocalNepseTodayPrices();
      if (!result.ok) {
        setMarketFallbackNotice(
          `Local API (localhost:8080) unreachable — using saved ${snapshot.stocks.length} companies`,
        );
        return;
      }

      const fetchedAt = result.timestamp ?? new Date().toISOString();
      const label = formatApiTimestampLabel(fetchedAt);
      const adv = result.stocks.filter((s) => s.changePct > 0).length;
      const dec = result.stocks.filter((s) => s.changePct < 0).length;
      const flat = result.stocks.filter((s) => s.changePct === 0).length;

      const updated = buildSnapshotFromStocks(
        snapshot,
        result.stocks,
        'local-api',
        label,
        fetchedAt,
        `Loaded ${result.stocks.length} companies from localhost:8080: ${adv} up, ${dec} down, and ${flat} flat. Top gainers, losers, signals, and After-Hours Outlook updated locally.`,
      );
      setSnapshot(updated);
      saveCachedMarketSnapshot(updated);
      setMarketFallbackNotice(null);
      setMarketError(null);
    } finally {
      setMarketLoading(false);
    }
  }, [snapshot]);

  /**
   * Optional live AI company analysis upgrade with 5-second timeout and 5-minute quota cooldown.
   */
  const analyzeCompanyLive = useCallback(
    async (rawSymbol: string) => {
      const clean = rawSymbol.trim().toUpperCase();
      if (!clean) return;

      const activeSession = getNepseSessionStatus();
      setSession(activeSession);
      setSelectedSymbol(clean);
      setActiveView('company');
      setCompanyError(null);
      setCompanyFallbackNotice(null);
      setRecentSearches(pushRecentSearch(clean));

      const baseline = getInitialCompany(clean, activeSession.isTradingWindow);
      if (baseline) {
        setCompanyAnalysis(baseline);
      } else {
        setCompanyAnalysis(null);
      }

      // If quota cooldown is active, show real saved close status right away
      if (getQuotaCooldownRemainingMs() > 0) {
        if (baseline) {
          const fallbackReport = buildCompanyLocalFallback(baseline, activeSession.isTradingWindow);
          setCompanyAnalysis(fallbackReport);
          setCompanyFallbackNotice('Using saved Dec 28 close — live source unreachable');
          const nextLog = appendForecastLog({
            targetType: 'STOCK',
            symbol: fallbackReport.symbol,
            name: `${fallbackReport.companyName} (Local Estimate)`,
            savedAt: fallbackReport.fetchedAt,
            sessionPhase: activeSession.phase,
            baseValue: fallbackReport.quote.ltp,
            expectedLow: fallbackReport.forecastToday.expectedLow,
            expectedBase: fallbackReport.forecastToday.expectedBase,
            expectedHigh: fallbackReport.forecastToday.expectedHigh,
            direction: fallbackReport.forecastToday.direction,
            confidencePct: fallbackReport.forecastToday.confidencePct,
            horizonLabel: fallbackReport.forecastToday.horizonLabel,
            summary: fallbackReport.forecastToday.summary,
          });
          setForecastLog(nextLog);
        } else {
          setCompanyError(
            `Live search is cooling down briefly and "${clean}" has no built-in data yet. Try NABIL, NICA, UPPER, CHCL, SHIVM, HDL, or GBIME.`,
          );
        }
        return;
      }

      setCompanyLoading(true);
      try {
        const response = await fetchWithTimeout('/api/company/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ symbol: clean, force: true }),
        });
        const payload = (await response.json()) as {
          session?: MarketSessionStatus;
          analysis?: CompanyAnalysis;
          cachedAnalysis?: CompanyAnalysis | null;
          error?: string;
          code?: string;
        };

        const latestSession = payload.session ?? getNepseSessionStatus();
        setSession(latestSession);

        if (!response.ok || !payload.analysis) {
          const msg = payload.error || `Could not fetch live info for ${clean}.`;
          const quotaHit = isQuotaOrRateLimitError(response.status, msg, payload.code);
          if (quotaHit) {
            markQuotaCooldown();
          }

          const fallbackBase = payload.cachedAnalysis ?? baseline;
          if (fallbackBase) {
            const fallbackReport = buildCompanyLocalFallback(
              fallbackBase,
              latestSession.isTradingWindow,
            );
            setCompanyAnalysis(fallbackReport);
            setCompanyFallbackNotice('Using saved Dec 28 close — live source unreachable');

            const nextLog = appendForecastLog({
              targetType: 'STOCK',
              symbol: fallbackReport.symbol,
              name: `${fallbackReport.companyName} (Local Estimate)`,
              savedAt: fallbackReport.fetchedAt,
              sessionPhase: latestSession.phase,
              baseValue: fallbackReport.quote.ltp,
              expectedLow: fallbackReport.forecastToday.expectedLow,
              expectedBase: fallbackReport.forecastToday.expectedBase,
              expectedHigh: fallbackReport.forecastToday.expectedHigh,
              direction: fallbackReport.forecastToday.direction,
              confidencePct: fallbackReport.forecastToday.confidencePct,
              horizonLabel: fallbackReport.forecastToday.horizonLabel,
              summary: fallbackReport.forecastToday.summary,
            });
            setForecastLog(nextLog);
          } else {
            setCompanyError(
              quotaHit
                ? `Live search hit a limit and no built-in data exists for "${clean}". Try NABIL, NICA, UPPER, CHCL, SHIVM, HDL, or GBIME.`
                : msg,
            );
          }
          return;
        }

        clearQuotaCooldown();
        const liveReport: CompanyAnalysis = {
          ...payload.analysis,
          sourceStatus: 'live-grounded',
        };
        setCompanyAnalysis(liveReport);
        saveCachedCompany(liveReport);

        const nextLog = appendForecastLog({
          targetType: 'STOCK',
          symbol: liveReport.symbol,
          name: liveReport.companyName,
          savedAt: liveReport.fetchedAt,
          sessionPhase: liveReport.sessionPhaseAtFetch,
          baseValue: liveReport.quote.ltp,
          expectedLow: liveReport.forecastToday.expectedLow,
          expectedBase: liveReport.forecastToday.expectedBase,
          expectedHigh: liveReport.forecastToday.expectedHigh,
          direction: liveReport.forecastToday.direction,
          confidencePct: liveReport.forecastToday.confidencePct,
          horizonLabel: liveReport.forecastToday.horizonLabel,
          summary: liveReport.forecastToday.summary,
        });
        setForecastLog(nextLog);
      } catch (err) {
        const isTimeout = err instanceof DOMException && err.name === 'AbortError';
        if (isTimeout) {
          markQuotaCooldown();
        }
        if (baseline) {
          const fallbackReport = buildCompanyLocalFallback(baseline, activeSession.isTradingWindow);
          setCompanyAnalysis(fallbackReport);
          setCompanyFallbackNotice('Using saved Dec 28 close — live source unreachable');
        } else {
          setCompanyError(
            `Live lookup timed out for "${clean}". Try one of the built-in tickers (NABIL, NICA, UPPER, CHCL, SHIVM, HDL, GBIME) or retry in a few minutes.`,
          );
        }
      } finally {
        setCompanyLoading(false);
      }
    },
    [],
  );

  /**
   * Instant zero-API navigation to any company profile using localStorage cache,
   * built-in seed data, OR any stock row inside the imported 280-company market sheet.
   */
  const selectCompanyInstant = useCallback(
    (rawSymbol: string) => {
      const clean = rawSymbol.trim().toUpperCase();
      if (!clean) return;

      setSelectedSymbol(clean);
      setActiveView('company');
      setCompanyError(null);
      setCompanyFallbackNotice(null);
      setRecentSearches(pushRecentSearch(clean));

      const local = getInitialCompany(clean, session.isTradingWindow);
      if (local) {
        setCompanyAnalysis(local);
        return;
      }

      // Check active (possibly imported 280-row) market sheet
      const sheetRow = snapshot.stocks.find((s) => s.symbol === clean);
      if (sheetRow) {
        setCompanyAnalysis(
          buildCompanyFromStockRow(
            sheetRow,
            session.isTradingWindow,
            snapshot.asOfDateLabel,
            snapshot.fetchedAt,
            snapshot.sourceStatus,
          ),
        );
        return;
      }

      void analyzeCompanyLive(clean);
    },
    [session.isTradingWindow, snapshot, analyzeCompanyLive],
  );

  /**
   * Replaces the active market sheet with all imported CSV/TSV/JSON rows (no company cap),
   * persists them in localStorage, and updates breadth counts and summary locally.
   */
  const handleImportSheet = useCallback(
    (importedStocks: StockRow[], label: string) => {
      const adv = importedStocks.filter((s) => s.changePct > 0).length;
      const dec = importedStocks.filter((s) => s.changePct < 0).length;
      const flat = importedStocks.filter((s) => s.changePct === 0).length;

      const updated = buildSnapshotFromStocks(
        snapshot,
        importedStocks,
        'cached',
        `${label} (${importedStocks.length} stocks)`,
        new Date().toISOString(),
        `Loaded ${importedStocks.length} companies from "${label}": ${adv} up, ${dec} down, and ${flat} flat. Top gainers, losers, signals, and After-Hours Outlook updated automatically.`,
      );

      setSnapshot(updated);
      saveCachedMarketSnapshot(updated);
      setMarketFallbackNotice(null);
      setMarketError(null);
    },
    [snapshot],
  );

  const handleToggleWatchlist = useCallback((symbol: string) => {
    const clean = symbol.trim().toUpperCase();
    setWatchlist((prev) => {
      const exists = prev.includes(clean);
      const next = exists ? prev.filter((s) => s !== clean) : [clean, ...prev];
      saveWatchlist(next);
      return next;
    });
  }, []);

  const handleAddWatchlist = useCallback((symbol: string) => {
    const clean = symbol.trim().toUpperCase();
    setWatchlist((prev) => {
      if (prev.includes(clean)) return prev;
      const next = [clean, ...prev];
      saveWatchlist(next);
      return next;
    });
  }, []);

  const handleTopRefresh = useCallback(() => {
    if (activeView === 'company' && selectedSymbol) {
      void analyzeCompanyLive(selectedSymbol);
    } else {
      void refreshLiveMarket();
    }
  }, [activeView, selectedSymbol, analyzeCompanyLive, refreshLiveMarket]);

  const handleOpenLogTarget = useCallback(
    (entry: SavedForecastEntry) => {
      if (entry.targetType === 'INDEX') {
        setActiveView('market');
      } else {
        selectCompanyInstant(entry.symbol);
      }
    },
    [selectCompanyInstant],
  );

  return (
    <div className="min-h-screen flex flex-col bg-transparent text-[#F1F5F9]">
      <TopBar
        activeView={activeView}
        onSelectView={setActiveView}
        onRefresh={handleTopRefresh}
        isRefreshing={activeView === 'company' ? companyLoading : marketLoading}
      />

      <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 pb-14">
        {activeView === 'market' && (
          <MarketSheetView
            session={session}
            snapshot={snapshot}
            isLoading={marketLoading}
            error={marketError}
            fallbackNotice={marketFallbackNotice}
            watchlist={watchlist}
            onRetry={() => void refreshLiveMarket()}
            onToggleWatchlist={handleToggleWatchlist}
            onSelectCompany={selectCompanyInstant}
            onImportSheet={handleImportSheet}
          />
        )}

        {activeView === 'company' && (
          <CompanyAnalysisView
            session={session}
            selectedSymbol={selectedSymbol}
            analysis={companyAnalysis}
            isLoading={companyLoading}
            error={companyError}
            fallbackNotice={companyFallbackNotice}
            recentSearches={recentSearches}
            watchlist={watchlist}
            onSelectSymbol={selectCompanyInstant}
            onAnalyzeLive={(sym) => void analyzeCompanyLive(sym)}
            onToggleWatchlist={handleToggleWatchlist}
            onBackToMarket={() => setActiveView('market')}
          />
        )}

        {activeView === 'watchlist' && (
          <WatchlistView
            session={session}
            watchlist={watchlist}
            snapshot={snapshot}
            onAddTicker={handleAddWatchlist}
            onRemoveTicker={handleToggleWatchlist}
            onSelectCompany={selectCompanyInstant}
            onExploreMarket={() => setActiveView('market')}
          />
        )}

        {activeView === 'log' && (
          <ForecastLogView
            session={session}
            entries={forecastLog}
            onRemoveEntry={(id) => setForecastLog(removeForecastLogEntry(id))}
            onClearAll={() => {
              clearForecastLog();
              setForecastLog([]);
            }}
            onOpenTarget={handleOpenLogTarget}
          />
        )}
      </main>

      <footer className="border-t border-[#1F2D46] bg-[#0B101B]/80">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
          <span>NEPSE Pulse · Easy-to-read market guide, not financial advice.</span>
          <span>Live hours: Mon–Fri, 10:30 AM–3:00 PM NPT</span>
        </div>
      </footer>
    </div>
  );
}
