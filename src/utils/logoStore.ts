import { BUILTIN_LOGOS, BUILTIN_LOGO_SYMBOLS } from '../data/builtinLogos.ts';

const CUSTOM_LOGOS_KEY = 'nepse_custom_logos';
const SHOW_LOGOS_KEY = 'nepse_show_logos_v1';

export type CustomLogoMap = Record<string, string>;
export type LogoSourceKind = 'custom' | 'local' | 'fallback';

function getPublicLogosBase(): string {
  const raw = typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL ? import.meta.env.BASE_URL : '/';
  const normalized = raw.endsWith('/') ? raw : `${raw}/`;
  return `${normalized}logos/`;
}

const listeners = new Set<() => void>();
const failedUrls = new Set<string>();

let availableLocalFiles: Set<string> | null = null;
let probePublicLogosFallback = false;
let localManifestPromise: Promise<void> | null = null;

function notify(): void {
  listeners.forEach((fn) => fn());
}

export function subscribeLogoStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Accepts only safe image URLs or data:image/... URIs (blocks javascript:, data:text/html, etc.)
 */
export function isSafeLogoUrl(raw: string): boolean {
  const url = raw.trim();
  if (!url) return false;
  if (url.startsWith('/')) return !url.startsWith('//');
  if (/^https?:\/\//i.test(url)) return true;
  if (/^data:image\/(png|jpe?g|svg\+xml|webp|gif|x-icon|bmp);/i.test(url)) return true;
  return false;
}

export function loadCustomLogos(): CustomLogoMap {
  try {
    const raw = window.localStorage.getItem(CUSTOM_LOGOS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: CustomLogoMap = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v !== 'string') continue;
      const sym = k.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (sym && isSafeLogoUrl(v)) {
        clean[sym] = v.trim();
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveCustomLogos(map: CustomLogoMap): CustomLogoMap {
  const clean: CustomLogoMap = {};
  for (const [k, v] of Object.entries(map)) {
    const sym = k.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (sym && typeof v === 'string' && isSafeLogoUrl(v)) {
      clean[sym] = v.trim();
    }
  }
  try {
    window.localStorage.setItem(CUSTOM_LOGOS_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors gracefully
  }
  // Clear cached failure states for freshly supplied URLs
  for (const url of Object.values(clean)) {
    failedUrls.delete(url);
  }
  notify();
  return clean;
}

export function clearCustomLogos(): void {
  try {
    window.localStorage.removeItem(CUSTOM_LOGOS_KEY);
  } catch {
    // Ignore
  }
  notify();
}

export function loadShowLogosPref(): boolean {
  try {
    const raw = window.localStorage.getItem(SHOW_LOGOS_KEY);
    if (raw === null) return true; // ON by default
    return raw === 'true';
  } catch {
    return true;
  }
}

export function saveShowLogosPref(enabled: boolean): void {
  try {
    window.localStorage.setItem(SHOW_LOGOS_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore
  }
  notify();
}

export function markLogoUrlFailed(url: string): void {
  failedUrls.add(url);
}

export function hasLogoUrlFailed(url: string): boolean {
  return failedUrls.has(url);
}

/**
 * Fetches the list of SVG/PNG files in public/logos/ once so we avoid 404 console spam
 * for missing tickers while automatically rendering any dropped-in local file.
 */
export function ensureLocalLogoManifest(): void {
  if (localManifestPromise) return;
  localManifestPromise = fetch('/api/logos/available', {
    headers: { Accept: 'application/json' },
  })
    .then(async (res) => {
      if (!res.ok) {
        // Static Vite-only environment without Express endpoint: allow direct probe
        probePublicLogosFallback = true;
        availableLocalFiles = new Set();
        notify();
        return;
      }
      const data = (await res.json()) as { files?: unknown };
      if (Array.isArray(data.files)) {
        availableLocalFiles = new Set(
          data.files
            .filter((f): f is string => typeof f === 'string')
            .map((f) => f.toUpperCase()),
        );
        probePublicLogosFallback = false;
      } else {
        probePublicLogosFallback = true;
        availableLocalFiles = new Set();
      }
      notify();
    })
    .catch(() => {
      probePublicLogosFallback = true;
      availableLocalFiles = new Set();
      notify();
    });
}

/**
 * Resolves candidate local `${import.meta.env.BASE_URL}logos/SYMBOL.svg` and `.png` URLs
 * obeying the server manifest (zero 404 noise) or probing directly on static builds.
 */
export function getLocalLogoCandidates(symbol: string): string[] {
  const sym = symbol.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!sym) return [];

  if (availableLocalFiles === null) {
    return [];
  }

  const base = getPublicLogosBase();

  if (!probePublicLogosFallback) {
    const out: string[] = [];
    if (availableLocalFiles.has(`${sym}.SVG`)) out.push(`${base}${sym}.svg`);
    if (availableLocalFiles.has(`${sym}.PNG`)) out.push(`${base}${sym}.png`);
    if (availableLocalFiles.has(`${sym}.WEBP`)) out.push(`${base}${sym}.webp`);
    return out;
  }

  // Fallback for static-only hosts without /api/logos/available
  return [`${base}${sym}.svg`, `${base}${sym}.png`];
}

export interface LogoPackStats {
  loadedCount: number;
  totalCount: number;
  customCount: number;
  publicFileCount: number;
  builtinCount: number;
  manifestReady: boolean;
}

/**
 * Counts how many of the currently loaded market companies have a real logo
 * (custom upload, public/logos file, or built-in geometric starter SVG).
 */
export function getLogoPackStats(companySymbols: string[]): LogoPackStats {
  const customLogos = loadCustomLogos();
  const publicFiles = new Set<string>();
  if (availableLocalFiles && !probePublicLogosFallback) {
    for (const file of availableLocalFiles) {
      const sym = file.replace(/\.(SVG|PNG|WEBP|JPG|JPEG)$/i, '').toUpperCase();
      if (sym) publicFiles.add(sym);
    }
  }
  const builtinSet = new Set(BUILTIN_LOGO_SYMBOLS);

  const uniqueSymbols = new Set(
    companySymbols.map((s) => s.trim().toUpperCase()).filter(Boolean),
  );

  if (uniqueSymbols.size === 0) {
    const union = new Set([...Object.keys(customLogos), ...publicFiles, ...builtinSet]);
    return {
      loadedCount: union.size,
      totalCount: union.size,
      customCount: Object.keys(customLogos).length,
      publicFileCount: publicFiles.size,
      builtinCount: builtinSet.size,
      manifestReady: availableLocalFiles !== null,
    };
  }

  let loadedCount = 0;
  for (const sym of uniqueSymbols) {
    if (customLogos[sym] || publicFiles.has(sym) || builtinSet.has(sym)) {
      loadedCount++;
    }
  }

  return {
    loadedCount,
    totalCount: uniqueSymbols.size,
    customCount: Object.keys(customLogos).length,
    publicFileCount: publicFiles.size,
    builtinCount: builtinSet.size,
    manifestReady: availableLocalFiles !== null,
  };
}

/**
 * Triggers a 1-click browser download of the built-in NEPSE starter logo pack JSON.
 */
export function downloadStarterLogoPackJson(): void {
  const json = JSON.stringify(BUILTIN_LOGOS, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'nepse-logo-starter-pack.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export interface ParsedLogoMapResult {
  map: CustomLogoMap;
  count: number;
  skipped: number;
  error?: string;
}

export function parseLogoMapJson(rawText: string): ParsedLogoMapResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { map: {}, count: 0, skipped: 0, error: 'Paste a JSON mapping or upload a file first.' };
  }
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        map: {},
        count: 0,
        skipped: 0,
        error: 'Expected a JSON object mapping symbols to URLs, e.g. { "NABIL": "https://..." }.',
      };
    }
    const map: CustomLogoMap = {};
    let skipped = 0;
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      const sym = k.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!sym || typeof v !== 'string' || !isSafeLogoUrl(v)) {
        skipped++;
        continue;
      }
      map[sym] = v.trim();
    }
    return {
      map,
      count: Object.keys(map).length,
      skipped,
      error: Object.keys(map).length === 0 ? 'No valid safe logo URLs or data URIs found.' : undefined,
    };
  } catch {
    return {
      map: {},
      count: 0,
      skipped: 0,
      error: 'Invalid JSON syntax. Check quotes, commas, and braces.',
    };
  }
}

export const SAMPLE_LOGO_MAP_JSON = `{
  "NABIL": "https://example.com/logos/nabil.png",
  "NICA": "https://example.com/logos/nica.svg",
  "UPPER": "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='8' fill='%2306B6D4'/><text x='16' y='21' font-family='sans-serif' font-size='13' font-weight='bold' text-anchor='middle' fill='%2306131C'>UP</text></svg>"
}`;
