import { ArrowDownRight, ArrowRight, ArrowUpRight, ShieldAlert, TrendingUp } from 'lucide-react';
import type { ForecastBand } from '../types/market.ts';
import { fmtNumber, fmtPct, getDirectionStyle } from '../utils/format.ts';
import { InfoTip } from './InfoTip.tsx';

interface ForecastCardProps {
  title: string;
  currentValue: number;
  unitPrefix?: string;
  forecast: ForecastBand;
  compact?: boolean;
}

export function ForecastCard({
  title,
  currentValue,
  unitPrefix = '',
  forecast,
  compact = false,
}: ForecastCardProps) {
  const style = getDirectionStyle(forecast.direction);

  const DirectionIcon =
    forecast.direction === 'Up'
      ? ArrowUpRight
      : forecast.direction === 'Down'
        ? ArrowDownRight
        : ArrowRight;

  const guessMeta = (() => {
    const pct = forecast.expectedChangeBasePct;
    if (pct >= 1.8) return { label: 'Likely Up', tone: 'up' as const };
    if (pct >= 0.4) return { label: 'Slight Up', tone: 'up' as const };
    if (pct <= -1.8) return { label: 'Likely Down', tone: 'down' as const };
    if (pct <= -0.4) return { label: 'Slight Down', tone: 'down' as const };
    return { label: 'Flat / Sideways', tone: 'flat' as const };
  })();

  const buyerMood =
    forecast.technicalMetrics
      ? forecast.technicalMetrics.rsi14 >= 66
        ? 'Heated'
        : forecast.technicalMetrics.rsi14 <= 38
          ? 'Bargain'
          : 'Balanced'
      : null;

  return (
    <div className="bg-[#121A2B] border border-[#1F2D46] rounded-xl p-5 flex flex-col gap-4 h-full">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#94A3B8]">
            {forecast.horizonLabel}
            <InfoTip
              term="Likely Range"
              text="Estimated range based on recent moves — educational guide, not a guarantee."
            />
          </p>
          <h3 className="text-base sm:text-lg font-bold text-[#F1F5F9] mt-0.5 leading-snug">
            {title}
          </h3>
          {forecast.methodLabel && (
            <p className="text-[11px] font-medium text-[#FBBF24] mt-1">
              {forecast.methodLabel}
            </p>
          )}
        </div>

        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-semibold whitespace-nowrap shrink-0 ${style.surface} ${style.text} ${style.border}`}
        >
          <DirectionIcon className="w-3.5 h-3.5" />
          {guessMeta.label}
        </span>
      </div>

      {/* 3-Box Summary Row (no confusing range slider or tick jargon) */}
      <div className="grid grid-cols-3 gap-2.5 pt-3 border-t border-[#1F2D46]">
        <div className="bg-[#0B101B] border border-[#1F2D46] rounded-lg p-2.5">
          <p className="text-[10px] text-[#94A3B8]">Guess</p>
          <p className={`font-mono tabular-nums text-sm sm:text-base font-bold mt-0.5 ${style.text}`}>
            {unitPrefix}{fmtNumber(forecast.expectedBase, 0)}
          </p>
          <p className={`font-mono tabular-nums text-[11px] ${style.text}`}>
            {fmtPct(forecast.expectedChangeBasePct)}
          </p>
        </div>

        <div className="bg-[#10B981]/6 border border-[#10B981]/25 rounded-lg p-2.5">
          <p className="text-[10px] text-[#6EE7B7]">If It Rises</p>
          <p className="font-mono tabular-nums text-sm sm:text-base font-bold text-[#F1F5F9] mt-0.5">
            {unitPrefix}{fmtNumber(forecast.expectedHigh, 0)}
          </p>
          <p className="font-mono tabular-nums text-[11px] text-[#34D399]">
            {fmtPct(forecast.expectedChangeHighPct)}
          </p>
        </div>

        <div className="bg-[#F43F5E]/6 border border-[#F43F5E]/25 rounded-lg p-2.5">
          <p className="text-[10px] text-[#FDA4AF]">If It Drops</p>
          <p className="font-mono tabular-nums text-sm sm:text-base font-bold text-[#F1F5F9] mt-0.5">
            {unitPrefix}{fmtNumber(forecast.expectedLow, 0)}
          </p>
          <p className="font-mono tabular-nums text-[11px] text-[#FB7185]">
            {fmtPct(forecast.expectedChangeLowPct)}
          </p>
        </div>
      </div>

      {/* Simple Context Strip */}
      <div className="flex items-center justify-between text-[11px] text-[#94A3B8] px-1">
        <span>
          Now: <strong className="font-mono tabular-nums text-[#F1F5F9]">{unitPrefix}{fmtNumber(currentValue)}</strong>
        </span>
        <span className="font-mono tabular-nums text-[#CBD5E1] font-semibold">
          {forecast.confidencePct}% steady pattern
          <InfoTip
            term="Pattern Score"
            text="Shows how calm or predictable the recent price trend looks."
          />
        </span>
      </div>

      {/* Compact Metric Strip */}
      {forecast.technicalMetrics && (
        <div className="grid grid-cols-3 gap-2 py-2.5 px-3 bg-[#172136] border border-[#1F2D46] rounded-lg text-[11px]">
          <div>
            <span className="text-[#94A3B8]">Recent Avg</span>
            <span className="block font-mono tabular-nums text-[#F1F5F9] font-semibold">
              {unitPrefix}{fmtNumber(forecast.technicalMetrics.smaLong, 0)}
            </span>
          </div>
          <div className="text-center">
            <span className="text-[#94A3B8]">Mood</span>
            <span className="block text-[#F1F5F9] font-semibold">{buyerMood}</span>
          </div>
          <div className="text-right">
            <span className="text-[#94A3B8]">Typical Swing</span>
            <span className="block font-mono tabular-nums text-[#F1F5F9] font-semibold">
              ±{forecast.technicalMetrics.volatilityPct.toFixed(1)}%
            </span>
          </div>
        </div>
      )}

      <p className="text-xs sm:text-[13px] text-[#CBD5E1] leading-relaxed">{forecast.summary}</p>

      {!compact && (forecast.catalysts.length > 0 || forecast.risks.length > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#1F2D46] text-xs mt-auto">
          {forecast.catalysts.length > 0 && (
            <div>
              <p className="font-semibold text-[#34D399] inline-flex items-center gap-1.5 mb-1.5">
                <TrendingUp className="w-3.5 h-3.5" />
                Upside Drivers
              </p>
              <ul className="space-y-1 text-[#94A3B8]">
                {forecast.catalysts.slice(0, 2).map((item, idx) => (
                  <li key={idx} className="leading-snug">+ {item}</li>
                ))}
              </ul>
            </div>
          )}
          {forecast.risks.length > 0 && (
            <div>
              <p className="font-semibold text-[#FB7185] inline-flex items-center gap-1.5 mb-1.5">
                <ShieldAlert className="w-3.5 h-3.5" />
                Key Risks
              </p>
              <ul className="space-y-1 text-[#94A3B8]">
                {forecast.risks.slice(0, 2).map((item, idx) => (
                  <li key={idx} className="leading-snug">− {item}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
