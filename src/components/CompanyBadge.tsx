import { useEffect, useMemo, useState } from 'react';
import { getBuiltinLogo } from '../data/builtinLogos.ts';
import { getMonogramText, getSectorBadgePalette } from '../utils/companyDisplay.ts';
import {
  ensureLocalLogoManifest,
  getLocalLogoCandidates,
  hasLogoUrlFailed,
  loadCustomLogos,
  loadShowLogosPref,
  type LogoSourceKind,
  markLogoUrlFailed,
  subscribeLogoStore,
} from '../utils/logoStore.ts';

export type CompanyBadgeSize = 'sm' | 'md' | 'lg';

interface CompanyBadgeProps {
  symbol: string;
  companyName?: string;
  sector?: string;
  size?: CompanyBadgeSize;
  /** Pass explicit override URL (used in LogoManagerModal preview) */
  overrideUrl?: string;
  /** Bypass the global "Show Logos" toggle (used in preview modal) */
  forceVisible?: boolean;
  className?: string;
}

interface CandidateEntry {
  url: string;
  source: Exclude<LogoSourceKind, 'fallback'>;
  isBuiltin?: boolean;
}

const SIZE_CLASSES: Record<CompanyBadgeSize, { box: string; text: string }> = {
  sm: { box: 'w-6 h-6 rounded-md', text: 'text-[9px]' },
  md: { box: 'w-7 h-7 rounded-md', text: 'text-[10px]' },
  lg: { box: 'w-10 h-10 rounded-lg', text: 'text-xs' },
};

/**
 * Shared hook keeping badges and table toggles synced with localStorage and /api/logos/available.
 */
export function useLogoPreferences() {
  const [version, setVersion] = useState(0);

  useEffect(() => {
    ensureLocalLogoManifest();
    return subscribeLogoStore(() => setVersion((v) => v + 1));
  }, []);

  const showLogos = useMemo(() => loadShowLogosPref(), [version]);
  const customLogos = useMemo(() => loadCustomLogos(), [version]);
  return { showLogos, customLogos, customCount: Object.keys(customLogos).length, logoVersion: version };
}

/**
 * Multi-tier NEPSE Company/Bank logo badge:
 * 1. User-saved custom logo in localStorage (`nepse_custom_logos`) -> data-logo-source="custom"
 * 2. Local file `${BASE_URL}logos/${SYMBOL}.svg` (or `.png`) -> data-logo-source="local"
 * 3. Built-in geometric starter SVG mark (`src/data/builtinLogos.ts`) -> data-logo-source="local"
 * 4. Crisp sector-colored monogram pill -> data-logo-source="fallback"
 */
export function CompanyBadge({
  symbol,
  companyName,
  sector,
  size = 'md',
  overrideUrl,
  forceVisible = false,
  className = '',
}: CompanyBadgeProps) {
  const { showLogos, customLogos, logoVersion } = useLogoPreferences();
  const [attemptIdx, setAttemptIdx] = useState(0);

  const cleanSym = symbol.trim().toUpperCase();

  const candidates = useMemo<CandidateEntry[]>(() => {
    const list: CandidateEntry[] = [];
    const seen = new Set<string>();

    const push = (entry: CandidateEntry) => {
      if (!entry.url || seen.has(entry.url) || hasLogoUrlFailed(entry.url)) return;
      seen.add(entry.url);
      list.push(entry);
    };

    // Tier 1: explicit preview override or user custom map in localStorage
    if (overrideUrl) {
      push({ url: overrideUrl, source: 'custom' });
    } else if (customLogos[cleanSym]) {
      push({ url: customLogos[cleanSym], source: 'custom' });
    }

    // Tier 2: local static files in public/logos/ using import.meta.env.BASE_URL
    const localCandidates = getLocalLogoCandidates(cleanSym);
    for (const url of localCandidates) {
      push({ url, source: 'local' });
    }

    // Tier 3: built-in geometric starter SVG marks for major NEPSE tickers
    const builtinUrl = getBuiltinLogo(cleanSym);
    if (builtinUrl) {
      push({ url: builtinUrl, source: 'local', isBuiltin: true });
    }

    return list;
  }, [cleanSym, customLogos, overrideUrl, attemptIdx, logoVersion]);

  // Reset attempt when symbol or overrideUrl changes
  useEffect(() => {
    setAttemptIdx(0);
  }, [cleanSym, overrideUrl]);

  if (!forceVisible && !showLogos) {
    return null;
  }

  const sizeCfg = SIZE_CLASSES[size];
  const palette = getSectorBadgePalette(sector);
  const monogram = getMonogramText(cleanSym);
  const label = companyName && companyName !== cleanSym ? `${cleanSym} — ${companyName}` : cleanSym;
  const active = candidates[0] ?? null;

  if (active) {
    const wrapperClasses = active.isBuiltin
      ? `inline-flex items-center justify-center shrink-0 overflow-hidden bg-transparent ${sizeCfg.box} ${className}`
      : `inline-flex items-center justify-center shrink-0 overflow-hidden bg-[#F1F5F9]/95 border border-[#2E4163] p-[2px] ${sizeCfg.box} ${className}`;

    return (
      <span
        title={label}
        data-logo-source={active.source}
        className={wrapperClasses}
      >
        <img
          src={active.url}
          alt={`${cleanSym} logo`}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => {
            markLogoUrlFailed(active.url);
            setAttemptIdx((n) => n + 1);
          }}
          className={active.isBuiltin ? 'w-full h-full object-cover' : 'w-full h-full object-contain rounded-[4px]'}
        />
      </span>
    );
  }

  return (
    <span
      title={label}
      data-logo-source="fallback"
      aria-label={`${cleanSym} monogram`}
      className={`inline-flex items-center justify-center shrink-0 font-mono font-bold tracking-tight border select-none ${sizeCfg.box} ${sizeCfg.text} ${palette.bg} ${palette.text} ${palette.border} ${className}`}
    >
      {monogram}
    </span>
  );
}
