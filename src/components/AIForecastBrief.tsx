import {
  AlertCircle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { CompanyAnalysis, ForecastBand } from '../types/market.ts';
import { fmtNumber, fmtPct } from '../utils/format.ts';

const EXPLAIN_CACHE_KEY = 'nepse_ai_explain_v1';

interface CachedExplain {
  key: string;
  explanation: string;
  disclaimer: string;
  savedAt: string;
}

function getPlainGuessLabel(forecast: ForecastBand): {
  label: string;
  tone: 'up' | 'down' | 'flat';
} {
  const pct = forecast.expectedChangeBasePct;
  if (pct >= 1.8) return { label: 'Likely Up', tone: 'up' };
  if (pct >= 0.4) return { label: 'Slight Up', tone: 'up' };
  if (pct <= -1.8) return { label: 'Likely Down', tone: 'down' };
  if (pct <= -0.4) return { label: 'Slight Down', tone: 'down' };
  return { label: 'Flat / Sideways', tone: 'flat' };
}

function buildBeginnerFiveDayNote(
  symbol: string,
  fiveDay: ForecastBand,
  guessLabel: string,
): string {
  const absSpan = Math.max(
    Math.abs(fiveDay.expectedChangeHighPct),
    Math.abs(fiveDay.expectedChangeLowPct),
  );
  const low = `Rs. ${fmtNumber(fiveDay.expectedLow)}`;
  const high = `Rs. ${fmtNumber(fiveDay.expectedHigh)}`;

  if (guessLabel === 'Flat / Sideways') {
    return `Over the next 5 market days, ${symbol} looks mostly calm and may move back and forth between ${low} and ${high}.`;
  }
  if (absSpan >= 6) {
    return `Over the next 5 market days, ${symbol} could swing a fair bit—expect bumpy moves anywhere between ${low} and ${high}.`;
  }
  if (fiveDay.expectedChangeBasePct > 0) {
    return `If buyers stay active over the next 5 days, ${symbol} may slowly drift higher toward ${high}, while dips could hold near ${low}.`;
  }
  return `If sellers stay in charge over the next 5 days, ${symbol} could cool off toward ${low} unless buyers step in near ${high}.`;
}

function loadCachedExplain(cacheKey: string): CachedExplain | null {
  try {
    const raw = window.localStorage.getItem(EXPLAIN_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, CachedExplain>;
    const hit = map?.[cacheKey];
    if (hit && typeof hit.explanation === 'string' && hit.explanation.trim()) {
      return hit;
    }
    return null;
  } catch {
    return null;
  }
}

function saveCachedExplain(entry: CachedExplain): void {
  try {
    const raw = window.localStorage.getItem(EXPLAIN_CACHE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, CachedExplain>) : {};
    map[entry.key] = entry;
    const keys = Object.keys(map);
    if (keys.length > 40) {
      delete map[keys[0]];
    }
    window.localStorage.setItem(EXPLAIN_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota issues gracefully
  }
}

interface AIForecastBriefProps {
  analysis: CompanyAnalysis;
  isTradingWindow: boolean;
}

export function AIForecastBrief({ analysis, isTradingWindow }: AIForecastBriefProps) {
  const { symbol, companyName, sector, quote, forecastToday, forecast5Day } = analysis;

  const nextGuess = useMemo(() => getPlainGuessLabel(forecastToday), [forecastToday]);
  const fiveDayGuess = useMemo(() => getPlainGuessLabel(forecast5Day), [forecast5Day]);

  const fiveDayNote = useMemo(
    () => buildBeginnerFiveDayNote(symbol, forecast5Day, fiveDayGuess.label),
    [symbol, forecast5Day, fiveDayGuess.label],
  );

  const cacheKey = `${symbol}_${Math.round(quote.ltp)}_${Math.round(forecastToday.expectedBase)}`;

  const [aiResult, setAiResult] = useState<{
    explanation: string;
    disclaimer: string;
    fromCache?: boolean;
  } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Restore any previously clicked AI explanation for this exact stock/price snapshot (zero quota call)
  useEffect(() => {
    const cached = loadCachedExplain(cacheKey);
    setAiResult(
      cached
        ? { explanation: cached.explanation, disclaimer: cached.disclaimer, fromCache: true }
        : null,
    );
    setAiError(null);
    setAiLoading(false);
  }, [cacheKey]);

  const handleExplainSimply = async () => {
    setAiLoading(true);
    setAiError(null);

    try {
      const res = await fetch('/api/company/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol,
          companyName,
          sector,
          ltp: quote.ltp,
          changePct: quote.changePct,
          nextHorizonLabel: isTradingWindow ? "Today's Session" : "Tomorrow's Session",
          nextGuessLabel: nextGuess.label,
          nextMid: forecastToday.expectedBase,
          nextHigh: forecastToday.expectedHigh,
          nextHighPct: forecastToday.expectedChangeHighPct,
          nextLow: forecastToday.expectedLow,
          nextLowPct: forecastToday.expectedChangeLowPct,
          fiveDayGuessLabel: fiveDayGuess.label,
          fiveDayMid: forecast5Day.expectedBase,
          fiveDayHigh: forecast5Day.expectedHigh,
          fiveDayHighPct: forecast5Day.expectedChangeHighPct,
          fiveDayLow: forecast5Day.expectedLow,
          fiveDayLowPct: forecast5Day.expectedChangeLowPct,
        }),
      });

      const payload = (await res.json()) as {
        explanation?: string;
        disclaimer?: string;
        error?: string;
      };

      if (!res.ok || !payload.explanation) {
        setAiError(
          payload.error || 'Could not reach AI right now. Your local forecast numbers above are still ready.',
        );
        return;
      }

      const cleanEntry: CachedExplain = {
        key: cacheKey,
        explanation: payload.explanation.trim(),
        disclaimer:
          payload.disclaimer || 'Not financial advice — rough estimate only based on recent price patterns.',
        savedAt: new Date().toISOString(),
      };
      saveCachedExplain(cleanEntry);
      setAiResult({
        explanation: cleanEntry.explanation,
        disclaimer: cleanEntry.disclaimer,
        fromCache: false,
      });
    } catch {
      setAiError('Network error reaching AI. The local numbers above remain available offline.');
    } finally {
      setAiLoading(false);
    }
  };

  const nextToneColor =
    nextGuess.tone === 'up'
      ? 'text-[#34D399]'
      : nextGuess.tone === 'down'
        ? 'text-[#FB7185]'
        : 'text-[#F1F5F9]';

  const nextToneBorder =
    nextGuess.tone === 'up'
      ? 'border-[#10B981]/30'
      : nextGuess.tone === 'down'
        ? 'border-[#F43F5E]/30'
        : 'border-[#2E4163]';

  const NextIcon =
    nextGuess.tone === 'up'
      ? ArrowUpRight
      : nextGuess.tone === 'down'
        ? ArrowDownRight
        : ArrowRight;

  const fiveToneColor =
    fiveDayGuess.tone === 'up'
      ? 'text-[#34D399]'
      : fiveDayGuess.tone === 'down'
        ? 'text-[#FB7185]'
        : 'text-[#CBD5E1]';

  return (
    <section
      aria-label="AI Forecast Brief"
      className="bg-[#121A2B] border border-[#1F2D46] rounded-xl p-5 sm:p-6 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-[#F1F5F9] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#22D3EE]" />
            <span>AI Forecast Brief</span>
          </h3>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            Plain-English outlook for <span className="font-mono font-semibold text-[#F1F5F9]">{symbol}</span> · Local math by default (zero quota)
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#0B101B] border border-[#1F2D46] font-mono tabular-nums text-xs text-[#CBD5E1]">
          Now: <strong className="text-[#F1F5F9]">Rs. {fmtNumber(quote.ltp)}</strong>
        </span>
      </div>

      {/* 3-Box Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        {/* Tomorrow's Guess */}
        <div className={`bg-[#0B101B] border rounded-xl p-4 flex flex-col justify-between ${nextToneBorder}`}>
          <p className="text-xs font-medium text-[#94A3B8]">
            {isTradingWindow ? "Today's Guess" : "Tomorrow's Guess"}
          </p>
          <div className="mt-2">
            <p className={`text-lg sm:text-xl font-bold inline-flex items-center gap-1.5 ${nextToneColor}`}>
              <NextIcon className="w-5 h-5 shrink-0" />
              <span>{nextGuess.label}</span>
            </p>
            <p className="font-mono tabular-nums text-xs sm:text-sm text-[#CBD5E1] mt-1">
              Around <strong className="text-[#F1F5F9]">Rs. {fmtNumber(forecastToday.expectedBase)}</strong>{' '}
              <span className="text-[#64748B]">({fmtPct(forecastToday.expectedChangeBasePct)})</span>
            </p>
          </div>
        </div>

        {/* If It Rises */}
        <div className="bg-[#10B981]/6 border border-[#10B981]/25 rounded-xl p-4 flex flex-col justify-between">
          <p className="text-xs font-medium text-[#6EE7B7] inline-flex items-center gap-1">
            <ArrowUpRight className="w-3.5 h-3.5" />
            If It Rises
          </p>
          <div className="mt-2">
            <p className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-[#F1F5F9]">
              Rs. {fmtNumber(forecastToday.expectedHigh)}
            </p>
            <p className="font-mono tabular-nums text-xs sm:text-sm font-semibold text-[#34D399] mt-0.5">
              {fmtPct(forecastToday.expectedChangeHighPct)} gain
            </p>
          </div>
        </div>

        {/* If It Drops */}
        <div className="bg-[#F43F5E]/6 border border-[#F43F5E]/25 rounded-xl p-4 flex flex-col justify-between">
          <p className="text-xs font-medium text-[#FDA4AF] inline-flex items-center gap-1">
            <ArrowDownRight className="w-3.5 h-3.5" />
            If It Drops
          </p>
          <div className="mt-2">
            <p className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-[#F1F5F9]">
              Rs. {fmtNumber(forecastToday.expectedLow)}
            </p>
            <p className="font-mono tabular-nums text-xs sm:text-sm font-semibold text-[#FB7185] mt-0.5">
              {fmtPct(forecastToday.expectedChangeLowPct)} drop
            </p>
          </div>
        </div>
      </div>

      {/* 5-Day Cheat Sheet Strip */}
      <div className="bg-[#0F172A]/80 border border-[#1F2D46] rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-[#F1F5F9] inline-flex items-center gap-1.5">
            <CalendarDays className="w-3.5 h-3.5 text-[#22D3EE]" />
            5-Day Cheat Sheet
          </p>
          <span className="text-[11px] text-[#64748B]">Next 5 market sessions</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="flex sm:block items-baseline justify-between gap-2">
            <span className="text-[#94A3B8]">5-Day Guess</span>
            <p className={`font-semibold text-sm mt-0.5 ${fiveToneColor}`}>
              {fiveDayGuess.label}{' '}
              <span className="font-mono tabular-nums text-xs text-[#CBD5E1] font-normal">
                (~Rs. {fmtNumber(forecast5Day.expectedBase)})
              </span>
            </p>
          </div>
          <div className="flex sm:block items-baseline justify-between gap-2">
            <span className="text-[#94A3B8]">Best-Case</span>
            <p className="font-mono tabular-nums text-sm font-bold text-[#34D399] mt-0.5">
              Rs. {fmtNumber(forecast5Day.expectedHigh)}{' '}
              <span className="text-xs font-medium text-[#6EE7B7]">
                ({fmtPct(forecast5Day.expectedChangeHighPct)})
              </span>
            </p>
          </div>
          <div className="flex sm:block items-baseline justify-between gap-2">
            <span className="text-[#94A3B8]">Worst-Case</span>
            <p className="font-mono tabular-nums text-sm font-bold text-[#FB7185] mt-0.5">
              Rs. {fmtNumber(forecast5Day.expectedLow)}{' '}
              <span className="text-xs font-medium text-[#FDA4AF]">
                ({fmtPct(forecast5Day.expectedChangeLowPct)})
              </span>
            </p>
          </div>
        </div>

        <p className="text-xs sm:text-[13px] text-[#CBD5E1] leading-relaxed pt-2.5 border-t border-[#1F2D46]">
          {fiveDayNote}
        </p>
      </div>

      {/* Optional On-Click AI Explanation */}
      <div className="space-y-3">
        {aiResult && (
          <div className="bg-[#22D3EE]/6 border border-[#22D3EE]/25 rounded-xl p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold text-[#67E8F9] inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Simple AI Explanation{aiResult.fromCache ? ' (Saved)' : ''}
              </p>
            </div>
            <p className="text-xs sm:text-sm text-[#F1F5F9] leading-relaxed">
              {aiResult.explanation}
            </p>
            <p className="text-[11px] text-[#94A3B8] pt-1">
              {aiResult.disclaimer}
            </p>
          </div>
        )}

        {aiError && (
          <div
            role="status"
            className="flex items-center gap-2 text-xs text-[#FCD34D] bg-[#F59E0B]/10 border border-[#F59E0B]/30 rounded-lg px-3.5 py-2.5"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-[#F59E0B]" />
            <span>{aiError}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-[11px] text-[#64748B]">
            Not financial advice — rough estimate only based on recent prices.
          </p>

          <button
            type="button"
            onClick={() => void handleExplainSimply()}
            disabled={aiLoading}
            className="inline-flex items-center gap-2 h-9 px-4 text-xs font-semibold text-[#06131C] bg-gradient-to-r from-[#10B981] to-[#22D3EE] hover:from-[#34D399] hover:to-[#67E8F9] disabled:opacity-60 rounded-lg transition-all whitespace-nowrap cursor-pointer"
          >
            {aiLoading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Explaining...
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                {aiResult ? 'Refresh AI Explanation' : 'Ask AI to Explain Simply'}
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
