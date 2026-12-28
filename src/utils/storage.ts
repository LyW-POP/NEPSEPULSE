import type { CompanyAnalysis, MarketSnapshot, SavedForecastEntry } from '../types/market.ts';

export const BASELINE_VERSION = '2026-12-28-v2';
export const BASELINE_CLOSE_DATE = '2026-12-28';
export const BASELINE_CLOSE_LABEL = 'Last Known Close (Dec 28)';

const KEYS = {
  BASELINE_VERSION: 'nepse_pulse_baseline_version',
  MARKET_SNAPSHOT: 'nepse_pulse_market_snapshot_v1',
  COMPANY_CACHE: 'nepse_pulse_company_cache_v1',
  WATCHLIST: 'nepse_pulse_watchlist_v1',
  RECENT_SEARCHES: 'nepse_pulse_recent_searches_v1',
  FORECAST_LOG: 'nepse_pulse_forecast_log_v1',
  QUOTA_COOLDOWN_UNTIL: 'nepse_pulse_quota_cooldown_until_v1',
} as const;

export const QUOTA_COOLDOWN_MS = 5 * 60_000;

/**
 * Ensures stale cached snapshots/companies/logs from an older baseline version
 * are cleared whenever a new baseline version ships, while preserving watchlist
 * and recent searches.
 */
export function ensureFreshBaselineVersion(): void {
  try {
    const stored = window.localStorage.getItem(KEYS.BASELINE_VERSION);
    if (stored !== BASELINE_VERSION) {
      window.localStorage.removeItem(KEYS.MARKET_SNAPSHOT);
      window.localStorage.removeItem(KEYS.COMPANY_CACHE);
      window.localStorage.removeItem(KEYS.FORECAST_LOG);
      window.localStorage.setItem(KEYS.BASELINE_VERSION, BASELINE_VERSION);
    }
  } catch {
    // Ignore storage errors gracefully
  }
}

// Run immediately on module load before initial reads
ensureFreshBaselineVersion();

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadCachedMarketSnapshot(): MarketSnapshot | null {
  return safeRead<MarketSnapshot | null>(KEYS.MARKET_SNAPSHOT, null);
}

export function saveCachedMarketSnapshot(snapshot: MarketSnapshot): void {
  safeWrite(KEYS.MARKET_SNAPSHOT, snapshot);
}

export function loadCachedCompany(symbol: string): CompanyAnalysis | null {
  const map = safeRead<Record<string, CompanyAnalysis>>(KEYS.COMPANY_CACHE, {});
  return map[symbol.toUpperCase()] ?? null;
}

export function saveCachedCompany(analysis: CompanyAnalysis): void {
  const map = safeRead<Record<string, CompanyAnalysis>>(KEYS.COMPANY_CACHE, {});
  const next: Record<string, CompanyAnalysis> = { ...map, [analysis.symbol.toUpperCase()]: analysis };
  const entries = Object.entries(next).sort(
    (a, b) => new Date(b[1].fetchedAt).getTime() - new Date(a[1].fetchedAt).getTime(),
  );
  safeWrite(KEYS.COMPANY_CACHE, Object.fromEntries(entries.slice(0, 20)));
}

export function loadWatchlist(): string[] {
  return safeRead<string[]>(KEYS.WATCHLIST, ['NABIL', 'UPPER', 'SHIVM']);
}

export function saveWatchlist(symbols: string[]): void {
  const unique = Array.from(new Set(symbols.map((s) => s.toUpperCase())));
  safeWrite(KEYS.WATCHLIST, unique);
}

export function loadRecentSearches(): string[] {
  return safeRead<string[]>(KEYS.RECENT_SEARCHES, []);
}

export function pushRecentSearch(symbol: string): string[] {
  const clean = symbol.trim().toUpperCase();
  const prev = loadRecentSearches().filter((s) => s !== clean);
  const next = [clean, ...prev].slice(0, 8);
  safeWrite(KEYS.RECENT_SEARCHES, next);
  return next;
}

export function loadForecastLog(): SavedForecastEntry[] {
  return safeRead<SavedForecastEntry[]>(KEYS.FORECAST_LOG, []);
}

export function appendForecastLog(entry: Omit<SavedForecastEntry, 'id'>): SavedForecastEntry[] {
  const prev = loadForecastLog();
  const nowMs = new Date(entry.savedAt).getTime();
  const duplicate = prev.some(
    (item) =>
      item.targetType === entry.targetType &&
      item.symbol === entry.symbol &&
      item.horizonLabel === entry.horizonLabel &&
      Math.abs(new Date(item.savedAt).getTime() - nowMs) < 10 * 60_000,
  );
  if (duplicate) return prev;

  const created: SavedForecastEntry = {
    ...entry,
    id: `${entry.symbol}-${Date.now()}`,
  };
  const next = [created, ...prev].slice(0, 60);
  safeWrite(KEYS.FORECAST_LOG, next);
  return next;
}

export function removeForecastLogEntry(id: string): SavedForecastEntry[] {
  const next = loadForecastLog().filter((item) => item.id !== id);
  safeWrite(KEYS.FORECAST_LOG, next);
  return next;
}

export function clearForecastLog(): void {
  safeWrite(KEYS.FORECAST_LOG, []);
}

export function getQuotaCooldownRemainingMs(): number {
  const until = safeRead<number>(KEYS.QUOTA_COOLDOWN_UNTIL, 0);
  if (!until || !Number.isFinite(until)) return 0;
  return Math.max(0, until - Date.now());
}

export function markQuotaCooldown(durationMs = QUOTA_COOLDOWN_MS): number {
  const until = Date.now() + durationMs;
  safeWrite(KEYS.QUOTA_COOLDOWN_UNTIL, until);
  return until;
}

export function clearQuotaCooldown(): void {
  safeWrite(KEYS.QUOTA_COOLDOWN_UNTIL, 0);
}
