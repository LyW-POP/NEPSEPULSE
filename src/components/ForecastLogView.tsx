import { History, Trash2 } from 'lucide-react';
import type { MarketSessionStatus, SavedForecastEntry } from '../types/market.ts';
import { fmtNumber, fmtTimestamp, getDirectionStyle } from '../utils/format.ts';
import { getPhaseBadgeText } from '../utils/nepseSession.ts';
import { SessionBanner } from './SessionBanner.tsx';

interface ForecastLogViewProps {
  session: MarketSessionStatus;
  entries: SavedForecastEntry[];
  onRemoveEntry: (id: string) => void;
  onClearAll: () => void;
  onOpenTarget: (entry: SavedForecastEntry) => void;
}

export function ForecastLogView({
  session,
  entries,
  onRemoveEntry,
  onClearAll,
  onOpenTarget,
}: ForecastLogViewProps) {
  return (
    <div className="space-y-6">
      <SessionBanner session={session} />

      <div className="bg-[#121A2B] border border-[#1F2D46] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#F1F5F9]">Saved Forecast Log</h1>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            Every NEPSE index and company forecast you inspect is saved locally so you can compare projections over time.
          </p>
        </div>

        {entries.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="h-9 px-3.5 text-xs font-semibold text-[#FB7185] bg-[#F43F5E]/10 border border-[#F43F5E]/30 hover:bg-[#F43F5E]/20 rounded-lg transition-colors cursor-pointer"
          >
            Clear Log
          </button>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="bg-[#121A2B] border border-[#1F2D46] rounded-xl p-10 text-center max-w-lg mx-auto">
          <History className="w-6 h-6 text-[#64748B] mx-auto mb-3" />
          <h2 className="text-base font-bold text-[#F1F5F9]">No saved forecasts yet</h2>
          <p className="text-sm text-[#94A3B8] mt-1.5">
            Refresh the market sheet or open any company to record its forecast range here.
          </p>
        </div>
      ) : (
        <div className="bg-[#121A2B] border border-[#1F2D46] rounded-xl overflow-hidden">
          <div className="overflow-x-auto desk-scroll">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="border-b border-[#1F2D46] bg-[#0F172A]/80 text-[11px] font-semibold text-[#94A3B8]">
                  <th className="py-3 pl-5 pr-3">Saved At</th>
                  <th className="py-3 px-3">Target</th>
                  <th className="py-3 px-3">Timeframe</th>
                  <th className="py-3 px-3 text-right">Start Price</th>
                  <th className="py-3 px-3 text-right">Likely Range</th>
                  <th className="py-3 px-3 text-right">Mood</th>
                  <th className="py-3 pl-3 pr-5 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F2D46] text-[13px]">
                {entries.map((entry) => {
                  const dir = getDirectionStyle(entry.direction);
                  const prefix = entry.targetType === 'STOCK' ? 'Rs. ' : '';
                  return (
                    <tr key={entry.id} className="hover:bg-[#172136] transition-colors">
                      <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                        <div className="font-mono tabular-nums text-xs text-[#F1F5F9]">
                          {fmtTimestamp(entry.savedAt)}
                        </div>
                        <div className="text-[11px] text-[#64748B]">
                          {getPhaseBadgeText(entry.sessionPhase)}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => onOpenTarget(entry)}
                          className="text-left group cursor-pointer"
                        >
                          <div className="font-mono font-bold text-[#F1F5F9] group-hover:text-[#22D3EE] transition-colors">
                            {entry.symbol}
                          </div>
                          <div className="text-[11px] text-[#64748B] truncate max-w-[180px]">
                            {entry.name}
                          </div>
                        </button>
                      </td>
                      <td className="py-3 px-3 text-xs text-[#94A3B8]">{entry.horizonLabel}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#F1F5F9]">
                        {prefix}
                        {fmtNumber(entry.baseValue)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-[#CBD5E1] whitespace-nowrap">
                        {prefix}
                        {fmtNumber(entry.expectedLow)} – {prefix}
                        {fmtNumber(entry.expectedHigh)}
                      </td>
                      <td className="py-3 px-3 text-right text-xs whitespace-nowrap">
                        <span className={`font-semibold ${dir.text}`}>
                          {dir.symbol} {entry.direction}
                        </span>
                        <span className="text-[#2E4163] mx-1.5" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-[#94A3B8]">
                          {entry.confidencePct}%
                        </span>
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right">
                        <button
                          type="button"
                          onClick={() => onRemoveEntry(entry.id)}
                          aria-label={`Delete forecast log entry for ${entry.symbol}`}
                          className="p-1.5 text-[#64748B] hover:text-[#FB7185] rounded-md hover:bg-[#F43F5E]/14 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
