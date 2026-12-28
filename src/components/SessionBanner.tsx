import { Clock, Database, Radio, WifiOff } from 'lucide-react';
import type { DataSourceStatus, MarketSessionStatus } from '../types/market.ts';
import { fmtRelativeTime } from '../utils/format.ts';

interface SessionBannerProps {
  session: MarketSessionStatus;
  fetchedAt?: string;
  asOfDateLabel?: string;
  sourceStatus?: DataSourceStatus;
}

const SOURCE_META: Record<
  DataSourceStatus,
  { badge: string; classes: string; detail: string; icon: typeof Radio }
> = {
  'live-grounded': {
    badge: 'Live',
    classes: 'bg-[#10B981]/12 text-[#34D399] border-[#10B981]/30',
    detail: 'Web-verified',
    icon: Radio,
  },
  'local-api': {
    badge: 'Local API',
    classes: 'bg-[#10B981]/12 text-[#34D399] border-[#10B981]/30',
    detail: 'localhost:8080',
    icon: Radio,
  },
  cached: {
    badge: 'Cached',
    classes: 'bg-[#06B6D4]/12 text-[#22D3EE] border-[#06B6D4]/30',
    detail: 'Saved offline',
    icon: Database,
  },
  seed: {
    badge: 'Last Known Close (Dec 28)',
    classes: 'bg-[#1D2942] text-[#CBD5E1] border-[#2E4163]',
    detail: 'Offline baseline',
    icon: WifiOff,
  },
  'local-fallback': {
    badge: 'Last Known Close (Dec 28)',
    classes: 'bg-[#F59E0B]/12 text-[#FBBF24] border-[#F59E0B]/30',
    detail: 'Local estimate',
    icon: WifiOff,
  },
};

export function SessionBanner({
  session,
  fetchedAt,
  asOfDateLabel,
  sourceStatus,
}: SessionBannerProps) {
  const phaseColor =
    session.phase === 'live'
      ? 'text-[#34D399]'
      : session.phase === 'pre-open'
        ? 'text-[#FBBF24]'
        : 'text-[#CBD5E1]';

  const sourceInfo = sourceStatus ? SOURCE_META[sourceStatus] : null;
  const SourceIcon = sourceInfo?.icon;
  const isFallbackOrSeed = sourceStatus === 'seed' || sourceStatus === 'local-fallback';
  const showDateLabel =
    asOfDateLabel &&
    !(isFallbackOrSeed && asOfDateLabel === sourceInfo?.badge);

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3.5 border-b border-[#1F2D46] text-xs sm:text-[13px] text-[#94A3B8]">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <Clock className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
        <span className={`font-semibold ${phaseColor}`}>{session.label}</span>
        <span aria-hidden="true" className="text-[#2E4163]">·</span>
        <span className="font-mono tabular-nums text-[#F1F5F9]">{session.nptFormatted}</span>
        <span aria-hidden="true" className="text-[#2E4163]">·</span>
        <span className="text-[#94A3B8]">{session.nextEventLabel}</span>
      </div>

      {sourceInfo && SourceIcon && (
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[#94A3B8]">
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-semibold border rounded-md whitespace-nowrap ${sourceInfo.classes}`}
          >
            <SourceIcon className="w-3 h-3" />
            {isFallbackOrSeed && asOfDateLabel && asOfDateLabel.startsWith('Last Known Close')
              ? asOfDateLabel
              : sourceInfo.badge}
          </span>
          <span className="text-xs text-[#94A3B8]">{sourceInfo.detail}</span>
          {fetchedAt && !isFallbackOrSeed && (
            <>
              <span aria-hidden="true" className="text-[#2E4163]">·</span>
              <span className="font-mono tabular-nums text-[#CBD5E1]">{fmtRelativeTime(fetchedAt)}</span>
            </>
          )}
          {showDateLabel && (
            <>
              <span aria-hidden="true" className="text-[#2E4163]">·</span>
              <span className="text-[#94A3B8]">{asOfDateLabel}</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
