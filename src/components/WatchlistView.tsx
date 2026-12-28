import { ArrowRight, Plus, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { buildSeedCompanyAnalysis } from '../data/seedData.ts';
import type { MarketSessionStatus, MarketSnapshot } from '../types/market.ts';
import { getShortCompanyName } from '../utils/companyDisplay.ts';
import { fmtNumber, fmtPct, fmtSigned, getDirectionStyle, getToneClasses } from '../utils/format.ts';
import { loadCachedCompany } from '../utils/storage.ts';
import { CompanyBadge } from './CompanyBadge.tsx';
import { SessionBanner } from './SessionBanner.tsx';

interface WatchlistViewProps {
  session: MarketSessionStatus;
  watchlist: string[];
  snapshot: MarketSnapshot | null;
  onAddTicker: (symbol: string) => void;
  onRemoveTicker: (symbol: string) => void;
  onSelectCompany: (symbol: string) => void;
  onExploreMarket: () => void;
}

export function WatchlistView({
  session,
  watchlist,
  snapshot,
  onAddTicker,
  onRemoveTicker,
  onSelectCompany,
  onExploreMarket,
}: WatchlistViewProps) {
  const [newTicker, setNewTicker] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTicker.trim().toUpperCase();
    if (/^[A-Z0-9]{2,14}$/.test(clean)) {
      onAddTicker(clean);
      setNewTicker('');
    }
  };

  return (
    <div className="space-y-6">
      <SessionBanner
        session={session}
        fetchedAt={snapshot?.fetchedAt}
        asOfDateLabel={snapshot?.asOfDateLabel}
        sourceStatus={snapshot?.sourceStatus}
      />

      <div className="bg-[#121A2B] border border-[#1F2D46] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#F1F5F9]">Personal Watchlist</h1>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            Saved locally in your browser without login · Click any ticker for full Price Story
          </p>
        </div>

        <form onSubmit={handleAdd} className="flex items-center gap-2">
          <input
            type="text"
            value={newTicker}
            onChange={(e) => setNewTicker(e.target.value.toUpperCase())}
            placeholder="Add ticker (e.g. NICA)"
            className="w-44 h-10 px-3 text-sm font-mono uppercase bg-[#0B101B] border border-[#1F2D46] rounded-lg text-[#F1F5F9] placeholder:font-sans placeholder:normal-case placeholder:text-[#64748B] focus:border-[#10B981]"
          />
          <button
            type="submit"
            disabled={!/^[A-Za-z0-9]{2,14}$/.test(newTicker.trim())}
            className="inline-flex items-center gap-1.5 h-10 px-4 text-xs sm:text-sm font-semibold text-[#06131C] bg-[#10B981] hover:bg-[#34D399] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add
          </button>
        </form>
      </div>

      {watchlist.length === 0 ? (
        <div className="bg-[#121A2B] border border-[#1F2D46] rounded-xl p-10 text-center max-w-lg mx-auto">
          <Star className="w-6 h-6 text-[#64748B] mx-auto mb-3" />
          <h2 className="text-base font-bold text-[#F1F5F9]">Your watchlist is empty</h2>
          <p className="text-sm text-[#94A3B8] mt-1.5">
            Star stocks from the market sheet or add a ticker above to track them here.
          </p>
          <button
            type="button"
            onClick={onExploreMarket}
            className="mt-4 h-10 px-4 text-sm font-semibold text-[#06131C] bg-[#10B981] hover:bg-[#34D399] rounded-lg cursor-pointer"
          >
            Browse Market Sheet
          </button>
        </div>
      ) : (
        <div className="bg-[#121A2B] border border-[#1F2D46] rounded-xl overflow-hidden">
          <div className="overflow-x-auto desk-scroll">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-[#1F2D46] bg-[#0F172A]/80 text-[11px] font-semibold text-[#94A3B8]">
                  <th className="py-3 pl-5 pr-3">Symbol</th>
                  <th className="py-3 px-3">Sector</th>
                  <th className="py-3 px-3 text-right">LTP</th>
                  <th className="py-3 px-3 text-right">Day Move</th>
                  <th className="py-3 px-3 text-right">Likely Range</th>
                  <th className="py-3 px-3 text-right">Mood</th>
                  <th className="py-3 pl-3 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F2D46] text-[13px]">
                {watchlist.map((sym) => {
                  const row = snapshot?.stocks.find((s) => s.symbol === sym);
                  const cached = loadCachedCompany(sym) ?? buildSeedCompanyAnalysis(sym, session.isTradingWindow);
                  const name = row?.companyName || cached?.companyName || 'NEPSE Listed Company';
                  const shortName = getShortCompanyName(sym, name);
                  const sector = row?.sector || cached?.sector || 'Click to inspect';
                  const ltp = row?.ltp ?? cached?.quote.ltp;
                  const chg = row?.change ?? cached?.quote.change;
                  const chgPct = row?.changePct ?? cached?.quote.changePct;
                  const low = row?.expectedRangeLow ?? cached?.forecastToday.expectedLow;
                  const high = row?.expectedRangeHigh ?? cached?.forecastToday.expectedHigh;
                  const dirBias = row?.directionBias ?? cached?.forecastToday.direction;
                  const conf = row?.confidencePct ?? cached?.forecastToday.confidencePct;
                  const dirStyle = dirBias ? getDirectionStyle(dirBias) : null;

                  return (
                    <tr key={sym} className="h-[56px] hover:bg-[#172136] transition-colors">
                      <td className="pl-5 pr-3">
                        <button
                          type="button"
                          onClick={() => onSelectCompany(sym)}
                          title={`${sym} — ${name}`}
                          className="flex items-center gap-2.5 text-left group cursor-pointer"
                        >
                          <CompanyBadge symbol={sym} companyName={name} sector={sector} size="md" />
                          <div className="min-w-0">
                            <div className="font-mono font-bold text-[#F1F5F9] group-hover:text-[#22D3EE] transition-colors">
                              {sym}
                            </div>
                            <div className="text-[11px] text-[#94A3B8] truncate max-w-[190px]">{shortName}</div>
                          </div>
                        </button>
                      </td>
                      <td className="px-3 text-xs text-[#94A3B8]">{sector}</td>
                      <td className="px-3 text-right font-mono tabular-nums font-semibold text-[#F1F5F9]">
                        {ltp !== undefined ? `Rs. ${fmtNumber(ltp)}` : '—'}
                      </td>
                      <td
                        className={`px-3 text-right font-mono tabular-nums font-semibold ${
                          chg !== undefined ? getToneClasses(chg) : 'text-[#64748B]'
                        }`}
                      >
                        {chg !== undefined && chgPct !== undefined
                          ? `${fmtSigned(chg)} (${fmtPct(chgPct)})`
                          : '—'}
                      </td>
                      <td className="px-3 text-right font-mono tabular-nums text-xs text-[#CBD5E1]">
                        {low !== undefined && high !== undefined
                          ? `${fmtNumber(low, 0)}–${fmtNumber(high, 0)}`
                          : '—'}
                      </td>
                      <td className="px-3 text-right text-xs whitespace-nowrap">
                        {dirStyle && dirBias ? (
                          <>
                            <span className={`font-semibold ${dirStyle.text}`}>
                              {dirStyle.symbol} {dirBias}
                            </span>
                            <span className="text-[#2E4163] mx-1.5" aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-[#94A3B8]">{conf}%</span>
                          </>
                        ) : (
                          <span className="text-[#64748B]">Not analyzed</span>
                        )}
                      </td>
                      <td className="pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectCompany(sym)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#22D3EE] bg-[#182238] border border-[#2E4163] rounded-md hover:border-[#22D3EE]/50 cursor-pointer"
                          >
                            Open
                            <ArrowRight className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveTicker(sym)}
                            aria-label={`Remove ${sym} from watchlist`}
                            className="p-1.5 text-[#64748B] hover:text-[#FB7185] rounded-md hover:bg-[#F43F5E]/14 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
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
