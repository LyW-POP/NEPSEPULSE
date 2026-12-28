import { ChevronDown, Download, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { downloadNepsePulseLogoSvg, NepsePulseLogo } from './NepsePulseLogo.tsx';

export type AppView = 'market' | 'company' | 'watchlist' | 'log';

interface TopBarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'market', label: 'Market Sheet' },
  { id: 'company', label: 'Company AI' },
  { id: 'watchlist', label: 'Watchlist' },
  { id: 'log', label: 'Forecast Log' },
];

export function TopBar({ activeView, onSelectView, onRefresh, isRefreshing }: TopBarProps) {
  const [logoMenuOpen, setLogoMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!logoMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setLogoMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [logoMenuOpen]);

  return (
    <header className="sticky top-0 z-30 bg-[#0B101B]/90 backdrop-blur-md border-b border-[#1F2D46]">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-[68px] sm:h-[76px] flex items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Prominent Bespoke Himalayan + Pulse Logo */}
        <button
          type="button"
          onClick={() => onSelectView('market')}
          className="cursor-pointer whitespace-nowrap shrink-0 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#10B981] transition-opacity hover:opacity-95"
          aria-label="NEPSE Pulse home"
        >
          <NepsePulseLogo
            showWordmark
            markClassName="w-[38px] h-[38px] sm:w-[48px] sm:h-[48px]"
          />
        </button>

        {/* Zone 2: Clean single-line desktop nav */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
          {NAV_ITEMS.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active ? 'text-[#F1F5F9]' : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-[20px] h-[2px] rounded-full bg-gradient-to-r from-[#10B981] to-[#06B6D4]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Primary Refresh + Compact Brand SVG Download Menu */}
        <div className="flex items-center gap-2 shrink-0">
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setLogoMenuOpen((v) => !v)}
              aria-label="Download NEPSE Pulse SVG logo"
              aria-expanded={logoMenuOpen}
              className="inline-flex items-center gap-1 h-10 px-2.5 sm:px-3 text-xs font-medium text-[#CBD5E1] bg-[#121A2B] border border-[#1F2D46] hover:border-[#2E4163] hover:text-[#F1F5F9] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Download Logo SVG"
            >
              <Download className="w-3.5 h-3.5 text-[#34D399]" />
              <span className="hidden sm:inline">SVG</span>
              <ChevronDown className="w-3 h-3 text-[#64748B]" />
            </button>

            {logoMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-52 bg-[#121A2B] border border-[#2E4163] rounded-lg shadow-2xl overflow-hidden py-1 z-50"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    downloadNepsePulseLogoSvg(true);
                    setLogoMenuOpen(false);
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-[#F1F5F9] hover:bg-[#1D2942] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span>Full Logo (.svg)</span>
                  <Download className="w-3.5 h-3.5 text-[#34D399]" />
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    downloadNepsePulseLogoSvg(false);
                    setLogoMenuOpen(false);
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-[#CBD5E1] hover:bg-[#1D2942] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span>Icon Mark Only (.svg)</span>
                  <Download className="w-3.5 h-3.5 text-[#22D3EE]" />
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 h-10 px-3.5 sm:px-4 text-xs sm:text-sm font-semibold text-[#06131C] bg-gradient-to-r from-[#10B981] to-[#22D3EE] hover:from-[#34D399] hover:to-[#67E8F9] disabled:opacity-60 disabled:cursor-wait rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{isRefreshing ? 'Syncing...' : 'Refresh Live Data'}</span>
            <span className="sm:hidden">{isRefreshing ? 'Sync...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Mobile single-line scrollable nav bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden border-t border-[#1F2D46] px-4 flex items-center gap-5 overflow-x-auto no-scrollbar h-11"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={`text-xs font-medium whitespace-nowrap shrink-0 h-full inline-flex items-center border-b-2 transition-colors ${
                active
                  ? 'border-[#10B981] text-[#F1F5F9]'
                  : 'border-transparent text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
