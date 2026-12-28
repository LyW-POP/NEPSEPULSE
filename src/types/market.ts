export type MarketPhase = 'pre-open' | 'live' | 'closed' | 'weekend';

export type ForecastDirection = 'Up' | 'Down' | 'Sideways';

export type NepseSector =
  | 'Commercial Banks'
  | 'Development Banks'
  | 'Finance'
  | 'Hydropower'
  | 'Life Insurance'
  | 'Non-Life Insurance'
  | 'Microfinance'
  | 'Manufacturing'
  | 'Hotels & Tourism'
  | 'Investment'
  | 'Others';

export interface MarketSessionStatus {
  phase: MarketPhase;
  label: string;
  nptFormatted: string;
  nptDateFormatted: string;
  nptDayOfWeek: string;
  nextEventLabel: string;
  isTradingWindow: boolean;
}

export interface CitationSource {
  url: string;
  title?: string;
  domain?: string;
}

export interface IndexMetric {
  name: string;
  value: number;
  change: number;
  changePct: number;
  open?: number;
  high?: number;
  low?: number;
}

export type DataSourceStatus = 'live-grounded' | 'local-api' | 'cached' | 'seed' | 'local-fallback';

export interface TechnicalMetrics {
  smaShort: number;
  smaLong: number;
  rsi14: number;
  volatilityPct: number;
}

export interface ForecastBand {
  horizonLabel: string;
  direction: ForecastDirection;
  expectedLow: number;
  expectedBase: number;
  expectedHigh: number;
  expectedChangeLowPct: number;
  expectedChangeBasePct: number;
  expectedChangeHighPct: number;
  confidencePct: number;
  summary: string;
  catalysts: string[];
  risks: string[];
  methodLabel?: string;
  technicalMetrics?: TechnicalMetrics;
}

export interface IndexHistoryPoint {
  date: string;
  value: number;
  volumeLabel?: string;
}

export interface StockRow {
  symbol: string;
  companyName: string;
  sector: string;
  securityId?: string;
  indexId?: number;
  ltp: number;
  change: number;
  changePct: number;
  open: number;
  high: number;
  low: number;
  closePrice?: number;
  hasIntradayRange?: boolean;
  volume: number;
  turnover?: number;
  previousClose?: number;
  directionBias: ForecastDirection;
  expectedRangeLow: number;
  expectedRangeHigh: number;
  confidencePct: number;
  note?: string;
}

export interface MarketSnapshot {
  fetchedAt: string;
  sessionPhaseAtFetch: MarketPhase;
  asOfDateLabel: string;
  sourceStatus: DataSourceStatus;
  cacheAgeMinutes?: number;
  indexData: {
    nepse: IndexMetric;
    sensitive: IndexMetric;
    float: IndexMetric;
    sensitiveFloat: IndexMetric;
    totalTurnoverNpr: string;
    totalTradedShares: string;
    totalTransactions: string;
    advancers?: number;
    decliners?: number;
    unchanged?: number;
  };
  indexHistory: IndexHistoryPoint[];
  dailyForecast: ForecastBand;
  stocks: StockRow[];
  sources: CitationSource[];
  marketSummary: string;
}

export interface CompanyHistoryPoint {
  date: string;
  close: number;
  high?: number;
  low?: number;
  volume?: number;
  event?: string;
}

export interface SwingEvent {
  dateLabel: string;
  direction: 'Up' | 'Down' | 'Flat';
  magnitudeLabel: string;
  title: string;
  context: string;
}

export interface CompanyAnalysis {
  symbol: string;
  companyName: string;
  sector: string;
  fetchedAt: string;
  asOfDateLabel: string;
  sessionPhaseAtFetch: MarketPhase;
  sourceStatus: DataSourceStatus;
  quote: {
    ltp: number;
    change: number;
    changePct: number;
    open: number;
    high: number;
    low: number;
    previousClose: number;
    volume: number;
    turnoverNpr?: string;
  };
  stats52Week: {
    high52w: number;
    low52w: number;
    peRatio?: string;
    eps?: string;
    bookValue?: string;
    marketCapNpr?: string;
    recentDividend?: string;
  };
  historyBasisNote: string;
  historicalSeries: CompanyHistoryPoint[];
  swingEvents: SwingEvent[];
  forecastToday: ForecastBand;
  forecast5Day: ForecastBand;
  fundamentalsSummary: string;
  sources: CitationSource[];
}

export interface SavedForecastEntry {
  id: string;
  targetType: 'INDEX' | 'STOCK';
  symbol: string;
  name: string;
  savedAt: string;
  sessionPhase: MarketPhase;
  baseValue: number;
  expectedLow: number;
  expectedBase: number;
  expectedHigh: number;
  direction: ForecastDirection;
  confidencePct: number;
  horizonLabel: string;
  summary: string;
}

export interface ApiErrorPayload {
  error: string;
  code?: string;
  retryable?: boolean;
}
