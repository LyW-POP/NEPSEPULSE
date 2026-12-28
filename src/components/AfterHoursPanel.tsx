import { CalendarClock, Clock, Compass, TrendingUp } from 'lucide-react';
import type { MarketSessionStatus, MarketSnapshot } from '../types/market.ts';
import { fmtNumber, fmtPct, fmtSigned, getToneClasses } from '../utils/format.ts';
import { computeAfterHoursOutlook } from '../utils/signals.ts';
import { MarketBreadthBar } from './MarketVisuals.tsx';

interface AfterHoursPanelProps {
  session: MarketSessionStatus;
  snapshot: MarketSnapshot;
}

/**
 * Shown automatically when NEPSE is closed (after 3:00 PM NPT, before 10:30 AM NPT, or weekends).
 * Calculated 100% locally in JavaScript with zero API quota usage.
 */
export function AfterHoursPanel({ session, snapshot }: AfterHoursPanelProps) {
  const outlook = computeAfterHoursOutlook(snapshot, session);

  const badgeLabel =
    snapshot.sourceStatus === 'local-api'
      ? snapshot.asOfDateLabel || 'Local API'
      : snapshot.sourceStatus === 'live-grounded'
        ? 'Live Close'
        : snapshot.sourceStatus === 'cached'
          ? snapshot.asOfDateLabel
          : 'Last Known Close (Dec 28)';

  return (
    <section
      aria-label="After-Hours Summary and Tomorrow's Outlook"
      className="bg-[#121A2B] border border-[#1F2D46] rounded-xl p-4 sm:p-5 mt-4"
    >
      {/* Top Row: Amber After-Hours indicator + Source & Countdown */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#1F2D46]">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-[#F59E0B]/14 text-[#FBBF24] border border-[#F59E0B]/30 whitespace-nowrap">
            <Clock className="w-3.5 h-3.5" />
            After-Hours
          </span>
          <h2 className="text-base sm:text-lg font-bold text-[#F1F5F9]">
            Tomorrow&apos;s Outlook
          </h2>
          <span className="hidden sm:inline text-[#2E4163]" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-xs text-[#94A3B8]">
            {session.nptFormatted}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
          <span className="font-medium text-[#CBD5E1]">{badgeLabel}</span>
          <span aria-hidden="true" className="text-[#2E4163]">·</span>
          <span className="inline-flex items-center gap-1 text-[#FBBF24]">
            <CalendarClock className="w-3.5 h-3.5" />
            {session.nextEventLabel}
          </span>
        </div>
      </div>

      {/* Visual-first 3-column grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-4 items-center">
        {/* Col 1: Final Close + Strongest Sector */}
        <div className="lg:col-span-4 grid grid-cols-2 gap-4 lg:pr-5 lg:border-r border-[#1F2D46]">
          <div>
            <p className="text-[11px] font-medium text-[#94A3B8]">Final Close</p>
            <p className="font-mono tabular-nums text-xl font-bold text-[#F1F5F9] mt-0.5">
              {fmtNumber(outlook.finalClose)}
            </p>
            <p className={`font-mono tabular-nums text-xs font-semibold ${getToneClasses(outlook.finalChange)}`}>
              {fmtSigned(outlook.finalChange)} ({fmtPct(outlook.finalChangePct)})
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-[#94A3B8]">Leading Sector</p>
            <p className="text-sm font-bold text-[#F1F5F9] mt-1 leading-snug">
              {outlook.strongestSector}
            </p>
            <p className={`font-mono tabular-nums text-xs font-semibold inline-flex items-center gap-1 mt-0.5 ${getToneClasses(outlook.strongestSectorAvgPct)}`}>
              <TrendingUp className="w-3 h-3" />
              {fmtPct(outlook.strongestSectorAvgPct)} avg
            </p>
          </div>
        </div>

        {/* Col 2: Visual Market Breadth Gauge */}
        <div className="lg:col-span-3 lg:px-2">
          <p className="text-[11px] font-medium text-[#94A3B8] mb-2">Market Breadth</p>
          <MarketBreadthBar
            advancers={outlook.gainersCount}
            decliners={outlook.losersCount}
            unchanged={outlook.unchangedCount}
            subtitle={outlook.breadthSourceNote}
          />
        </div>

        {/* Col 3: Tomorrow's Mood + 10:30 AM Focus */}
        <div className="lg:col-span-5 lg:pl-5 lg:border-l border-[#1F2D46] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#F1F5F9]">
              <Compass className="w-4 h-4 text-[#22D3EE]" />
              Next Session:{' '}
              <span className={outlook.tomorrowToneClass}>{outlook.tomorrowLabel}</span>
            </span>
            <span className="font-mono tabular-nums text-xs text-[#CBD5E1] bg-[#182238] border border-[#2E4163] px-2 py-0.5 rounded-md">
              {outlook.tomorrowRangeText}
            </span>
          </div>

          <p className="text-xs text-[#94A3B8] leading-snug">{outlook.tomorrowSummary}</p>

          <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1 text-[11px] text-[#CBD5E1]">
            {outlook.watchAt1030.map((line, idx) => (
              <span key={idx} className="inline-flex items-start gap-1.5 leading-snug">
                <span className="text-[#FBBF24] font-bold">10:30</span>
                <span className="text-[#94A3B8]">{line}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
