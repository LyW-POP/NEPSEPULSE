import type { ForecastDirection } from '../types/market.ts';

export function fmtNumber(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '—';
  return value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function fmtSigned(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '—';
  const prefix = value > 0 ? '+' : '';
  return `${prefix}${fmtNumber(value, decimals)}`;
}

export function fmtPct(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const prefix = value > 0 ? '+' : '';
  return `${prefix}${value.toFixed(2)}%`;
}

export function fmtVolume(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '—';
  return Math.round(value).toLocaleString('en-US');
}

export function fmtCompactVolume(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '—';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return Math.round(value).toString();
}

export function fmtRelativeTime(isoString: string): string {
  const ms = new Date(isoString).getTime();
  if (!Number.isFinite(ms)) return '—';
  const diffSec = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export function fmtTimestamp(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getToneClasses(value: number): string {
  if (value > 0) return 'text-[#34D399]';
  if (value < 0) return 'text-[#FB7185]';
  return 'text-[#94A3B8]';
}

export function getDirectionStyle(direction: ForecastDirection): {
  text: string;
  surface: string;
  border: string;
  bar: string;
  hex: string;
  symbol: string;
  label: string;
} {
  if (direction === 'Up') {
    return {
      text: 'text-[#34D399]',
      surface: 'bg-[#10B981]/12',
      border: 'border-[#10B981]/30',
      bar: 'bg-[#10B981]',
      hex: '#10B981',
      symbol: '↑',
      label: 'Upward Bias',
    };
  }
  if (direction === 'Down') {
    return {
      text: 'text-[#FB7185]',
      surface: 'bg-[#F43F5E]/12',
      border: 'border-[#F43F5E]/30',
      bar: 'bg-[#F43F5E]',
      hex: '#F43F5E',
      symbol: '↓',
      label: 'Downward Bias',
    };
  }
  return {
    text: 'text-[#FBBF24]',
    surface: 'bg-[#F59E0B]/12',
    border: 'border-[#F59E0B]/30',
    bar: 'bg-[#F59E0B]',
    hex: '#F59E0B',
    symbol: '→',
    label: 'Sideways',
  };
}
