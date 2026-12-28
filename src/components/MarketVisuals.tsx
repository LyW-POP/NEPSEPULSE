import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  CornerRightUp,
  Factory,
  Flame,
  HelpCircle,
  Hotel,
  Landmark,
  Layers,
  Shield,
  Sprout,
  TrendingDown,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { StockRow } from '../types/market.ts';
import { fmtCompactVolume, fmtNumber, fmtPct, getToneClasses } from '../utils/format.ts';
import type { SignalIconKey, StockSignal } from '../utils/signals.ts';

/* -------------------------------------------------------------------------- */
/*  Iconic Verdict Pill + Collapsible "Why" Popover                           */
/* -------------------------------------------------------------------------- */

function renderSignalIcon(key: SignalIconKey, className = 'w-3.5 h-3.5') {
  switch (key) {
    case 'push':
      return <Flame className={className} />;
    case 'bounce':
      return <CornerRightUp className={className} />;
    case 'dip':
      return <TrendingDown className={className} />;
    case 'caution':
      return <AlertTriangle className={className} />;
    default:
      return <Activity className={className} />;
  }
}

interface SignalBadgeProps {
  signal: StockSignal;
  showWhyToggle?: boolean;
}

export function SignalBadge({ signal, showWhyToggle = false }: SignalBadgeProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div ref={wrapRef} className="relative inline-flex items-center gap-1.5 justify-end">
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold border rounded-md whitespace-nowrap ${signal.bgClass} ${signal.textClass} ${signal.borderClass}`}
        title={signal.reason}
      >
        {renderSignalIcon(signal.iconKey, 'w-3 h-3 shrink-0')}
        <span>{signal.label}</span>
      </span>

      {showWhyToggle && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOpen((v) => !v);
          }}
          aria-label={`Why ${signal.label}?`}
          aria-expanded={open}
          className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#64748B] hover:text-[#CBD5E1] transition-colors cursor-pointer whitespace-nowrap px-1 py-0.5 rounded hover:bg-[#1D2942]"
        >
          <HelpCircle className="w-3 h-3" />
          <span className="hidden sm:inline">Why</span>
        </button>
      )}

      {open && (
        <div
          role="dialog"
          onClick={(e) => e.stopPropagation()}
          className="absolute right-0 bottom-full mb-2 z-50 w-60 rounded-lg bg-[#0F172A] border border-[#2E4163] p-3 text-left shadow-xl"
        >
          <div className={`inline-flex items-center gap-1.5 text-xs font-semibold mb-1 ${signal.textClass}`}>
            {renderSignalIcon(signal.iconKey, 'w-3.5 h-3.5')}
            <span>{signal.label}</span>
          </div>
          <p className="text-[11px] text-[#CBD5E1] leading-relaxed">{signal.reason}</p>
          <p className="text-[10px] text-[#64748B] mt-1.5">
            Educational summary only — not Buy/Sell advice.
          </p>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Market Breadth Segmented Gauge Bar (Advancers vs Unchanged vs Decliners)  */
/* -------------------------------------------------------------------------- */

interface MarketBreadthBarProps {
  advancers: number;
  decliners: number;
  unchanged?: number;
  subtitle?: string;
}

export function MarketBreadthBar({
  advancers,
  decliners,
  unchanged = 0,
  subtitle,
}: MarketBreadthBarProps) {
  const total = Math.max(1, advancers + decliners + unchanged);
  const advPct = (advancers / total) * 100;
  const flatPct = (unchanged / total) * 100;
  const decPct = (decliners / total) * 100;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1 font-mono tabular-nums font-semibold text-[#34D399]">
          <ArrowUpRight className="w-3.5 h-3.5" />
          {advancers} Up
        </span>
        <span className="font-mono tabular-nums text-[11px] text-[#94A3B8]">
          {unchanged > 0 ? `${unchanged} Flat` : subtitle ?? ''}
        </span>
        <span className="inline-flex items-center gap-1 font-mono tabular-nums font-semibold text-[#FB7185]">
          {decliners} Down
          <ArrowDownRight className="w-3.5 h-3.5" />
        </span>
      </div>

      <div
        className="flex h-2.5 w-full rounded-full overflow-hidden bg-[#1D2942] gap-[2px]"
        role="img"
        aria-label={`${advancers} advancing, ${unchanged} unchanged, ${decliners} declining`}
      >
        {advPct > 0 && (
          <div
            className="h-full bg-[#10B981] rounded-l-full transition-opacity"
            style={{ width: `${advPct}%` }}
          />
        )}
        {flatPct > 0 && (
          <div
            className="h-full bg-[#64748B]/70"
            style={{ width: `${flatPct}%` }}
          />
        )}
        {decPct > 0 && (
          <div
            className="h-full bg-[#F43F5E] rounded-r-full transition-opacity"
            style={{ width: `${decPct}%` }}
          />
        )}
      </div>

      <div className="flex items-center justify-between text-[11px] text-[#64748B] font-mono tabular-nums">
        <span>{Math.round(advPct)}% buyers</span>
        {subtitle && unchanged > 0 && <span className="font-sans">{subtitle}</span>}
        <span>{Math.round(decPct)}% sellers</span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Inline Session Range Bar (Low ↔ High with LTP & Prev Close markers)       */
/* -------------------------------------------------------------------------- */

interface SessionRangeBarProps {
  low: number;
  high: number;
  ltp: number;
  previousClose?: number;
  hasIntradayRange?: boolean;
  compact?: boolean;
}

export function SessionRangeBar({
  low,
  high,
  ltp,
  previousClose,
  hasIntradayRange = true,
  compact = false,
}: SessionRangeBarProps) {
  const safeLow = Math.min(low, ltp, previousClose ?? ltp);
  const safeHigh = Math.max(high, ltp, previousClose ?? ltp);
  const span = safeHigh - safeLow;
  const pct = (v: number) => (span > 0 ? Math.max(4, Math.min(96, ((v - safeLow) / span) * 100)) : 50);

  const ltpPos = pct(ltp);
  const prevPos = previousClose && previousClose > 0 ? pct(previousClose) : null;
  const isUp = previousClose ? ltp >= previousClose : ltpPos >= 50;

  return (
    <div className={compact ? 'w-20' : 'w-full min-w-[100px]'}>
      <div className="relative h-1.5 rounded-full bg-[#1D2942] overflow-visible">
        {/* Highlighted move segment from prev close to LTP */}
        {prevPos !== null && span > 0 && (
          <div
            className={`absolute top-0 bottom-0 rounded-full ${isUp ? 'bg-[#10B981]/55' : 'bg-[#F43F5E]/55'}`}
            style={{
              left: `${Math.min(prevPos, ltpPos)}%`,
              width: `${Math.max(4, Math.abs(ltpPos - prevPos))}%`,
            }}
          />
        )}
        {/* Previous close tick */}
        {prevPos !== null && span > 0 && (
          <span
            title={`Prev Close: Rs. ${fmtNumber(previousClose!)}`}
            className="absolute -top-0.5 w-[2px] h-2.5 bg-[#94A3B8]/80 rounded-full"
            style={{ left: `${prevPos}%` }}
          />
        )}
        {/* Current LTP marker */}
        <span
          title={`LTP: Rs. ${fmtNumber(ltp)}`}
          className={`absolute top-1/2 -translate-y-1/2 -ml-1 w-2 h-2 rounded-full ring-2 ring-[#121A2B] ${
            isUp ? 'bg-[#34D399]' : 'bg-[#FB7185]'
          }`}
          style={{ left: `${ltpPos}%` }}
        />
      </div>
      {!compact && (
        <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#64748B] mt-1">
          <span>{fmtNumber(safeLow, 0)}</span>
          <span className="font-sans text-[9px] text-[#64748B]">
            {hasIntradayRange ? 'L–H' : 'Prev–LTP'}
          </span>
          <span>{fmtNumber(safeHigh, 0)}</span>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Compact Inline SVG Sparkline                                              */
/* -------------------------------------------------------------------------- */

interface MiniSparklineProps {
  values: number[];
  positive?: boolean;
  width?: number;
  height?: number;
  className?: string;
}

export function MiniSparkline({
  values,
  positive = true,
  width = 88,
  height = 28,
  className = '',
}: MiniSparklineProps) {
  if (!values || values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const padY = 3;
  const stepX = width / (values.length - 1);

  const pts = values.map((v, i) => {
    const x = i * stepX;
    const y = height - padY - ((v - min) / range) * (height - padY * 2);
    return { x, y };
  });

  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${width},${height} L0,${height} Z`;
  const stroke = positive ? '#10B981' : '#F43F5E';
  const gradId = `sp-${positive ? 'up' : 'dn'}-${Math.round(min * 10)}-${values.length}`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={`overflow-visible shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={stroke}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={pts[pts.length - 1].x} cy={pts[pts.length - 1].y} r="2.2" fill={stroke} />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/*  Sector Heat Tiles Grid (interactive — click to filter the Market Sheet)   */
/* -------------------------------------------------------------------------- */

function getSectorIcon(sector: string) {
  const s = sector.toLowerCase();
  if (s.includes('commercial') || s.includes('development')) return Landmark;
  if (s.includes('hydropower')) return Zap;
  if (s.includes('microfinance')) return Sprout;
  if (s.includes('insurance')) return Shield;
  if (s.includes('finance') || s.includes('investment')) return Building2;
  if (s.includes('hotel')) return Hotel;
  if (s.includes('manufacturing')) return Factory;
  return Layers;
}

function getSectorShortLabel(sector: string): string {
  if (sector === 'Commercial Banks') return 'Banks';
  if (sector === 'Development Banks') return 'Dev Banks';
  if (sector === 'Non-Life Insurance') return 'Non-Life';
  if (sector === 'Life Insurance') return 'Life Ins.';
  if (sector === 'Hotels & Tourism') return 'Hotels';
  if (sector === 'Manufacturing') return 'Mfg.';
  return sector;
}

interface SectorHeatGridProps {
  stocks: StockRow[];
  activeSector: string;
  onSelectSector: (sectorFilter: string) => void;
}

export function SectorHeatGrid({ stocks, activeSector, onSelectSector }: SectorHeatGridProps) {
  const tiles = useMemo(() => {
    const map = new Map<string, { sumPct: number; volume: number; count: number; up: number }>();
    for (const s of stocks) {
      const key = s.sector || 'Others';
      const prev = map.get(key) ?? { sumPct: 0, volume: 0, count: 0, up: 0 };
      map.set(key, {
        sumPct: prev.sumPct + s.changePct,
        volume: prev.volume + (s.volume || 0),
        count: prev.count + 1,
        up: prev.up + (s.changePct > 0 ? 1 : 0),
      });
    }

    const totalVol = Math.max(
      1,
      Array.from(map.values()).reduce((acc, v) => acc + v.volume, 0),
    );

    return Array.from(map.entries())
      .map(([sector, stats]) => ({
        sector,
        avgPct: stats.sumPct / stats.count,
        volume: stats.volume,
        volWeightPct: (stats.volume / totalVol) * 100,
        count: stats.count,
        up: stats.up,
      }))
      .sort((a, b) => b.volume - a.volume)
      .slice(0, 8);
  }, [stocks]);

  if (tiles.length === 0) return null;

  const mapTileToFilter = (sector: string): string => {
    if (sector.toLowerCase().includes('insurance')) return 'Insurance';
    return sector;
  };

  return (
    <section aria-label="Sector Heat Map" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm sm:text-base font-semibold text-[#F1F5F9]">Sector Pulse</h3>
        <span className="text-[11px] text-[#64748B]">
          Click a tile to filter · Avg % move &amp; share volume weight
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        {tiles.map((t) => {
          const Icon = getSectorIcon(t.sector);
          const filterTarget = mapTileToFilter(t.sector);
          const isSelected = activeSector === filterTarget;
          const tone =
            t.avgPct >= 0.8
              ? 'bg-[#10B981]/14 border-[#10B981]/35 hover:bg-[#10B981]/20'
              : t.avgPct <= -0.8
                ? 'bg-[#F43F5E]/14 border-[#F43F5E]/35 hover:bg-[#F43F5E]/20'
                : t.avgPct > 0
                  ? 'bg-[#10B981]/8 border-[#1F2D46] hover:border-[#10B981]/40'
                  : t.avgPct < 0
                    ? 'bg-[#F43F5E]/8 border-[#1F2D46] hover:border-[#F43F5E]/40'
                    : 'bg-[#121A2B] border-[#1F2D46] hover:border-[#2E4163]';

          return (
            <button
              key={t.sector}
              type="button"
              onClick={() => onSelectSector(isSelected ? 'All' : filterTarget)}
              className={`text-left p-3 rounded-lg border transition-colors cursor-pointer flex flex-col justify-between gap-2 ${tone} ${
                isSelected ? 'ring-1 ring-[#22D3EE] border-[#22D3EE]/60' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <Icon className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                <span className="font-mono tabular-nums text-[10px] text-[#64748B]">
                  {t.count}
                </span>
              </div>

              <div>
                <p className="text-xs font-semibold text-[#F1F5F9] truncate">
                  {getSectorShortLabel(t.sector)}
                </p>
                <p className={`font-mono tabular-nums text-xs font-bold mt-0.5 ${getToneClasses(t.avgPct)}`}>
                  {fmtPct(t.avgPct)}
                </p>
              </div>

              <div className="space-y-1">
                <div className="h-1 w-full rounded-full bg-[#0B101B]/60 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${t.avgPct >= 0 ? 'bg-[#10B981]' : 'bg-[#F43F5E]'}`}
                    style={{ width: `${Math.max(8, Math.min(100, t.volWeightPct * 1.9))}%` }}
                  />
                </div>
                <p className="font-mono tabular-nums text-[9px] text-[#64748B] truncate">
                  Vol {fmtCompactVolume(t.volume)}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
