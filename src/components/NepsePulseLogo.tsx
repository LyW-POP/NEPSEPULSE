export interface NepsePulseLogoProps {
  /** Pixel height of the emblem mark (default 46px for hero header presence) */
  size?: number;
  /** Render the paired "NEPSE Pulse" wordmark beside the emblem */
  showWordmark?: boolean;
  /** Optional responsive Tailwind height classes for the emblem (overrides inline height/width) */
  markClassName?: string;
  className?: string;
}

/**
 * Standalone, self-contained SVG string for one-click download or swapping in a raster PNG later.
 */
export function getNepsePulseLogoSvg(includeWordmark = true): string {
  const emblem = `
  <defs>
    <linearGradient id="np-bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#132238" />
      <stop offset="100%" stop-color="#0B1322" />
    </linearGradient>
    <linearGradient id="np-ridge" x1="6" y1="48" x2="58" y2="14" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#10B981" stop-opacity="0.28" />
      <stop offset="55%" stop-color="#06B6D4" stop-opacity="0.22" />
      <stop offset="100%" stop-color="#34D399" stop-opacity="0.45" />
    </linearGradient>
    <linearGradient id="np-pulse" x1="8" y1="44" x2="56" y2="14" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#10B981" />
      <stop offset="52%" stop-color="#14B8A6" />
      <stop offset="100%" stop-color="#22D3EE" />
    </linearGradient>
  </defs>
  <rect x="1.5" y="1.5" width="61" height="61" rx="16" fill="url(#np-bg)" stroke="#233754" stroke-width="2" />
  <!-- Upward Himalayan mountain ridge silhouette -->
  <path d="M8 46 L21 29 L29 36 L41 19 L56 46 Z" fill="url(#np-ridge)" />
  <path d="M21 29 L29 36 L41 19" fill="none" stroke="rgba(148,163,184,0.22)" stroke-width="1.2" stroke-linejoin="round" />
  <!-- Subtle snow-ridge highlight on primary peak -->
  <path d="M36.5 25 L41 19 L45.2 26.5" fill="none" stroke="#67E8F9" stroke-opacity="0.35" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" />
  <!-- Geometric upward heartbeat / pulse wave -->
  <path d="M8 40 L18.5 40 L23.5 31 L29 45.5 L36.5 21 L42.5 32 L48 24.5 L55.5 18" fill="none" stroke="url(#np-pulse)" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" />
  <!-- Peak crest node -->
  <circle cx="55.5" cy="18" r="2.9" fill="#22D3EE" />`;

  if (!includeWordmark) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="256" height="256" fill="none" role="img" aria-label="NEPSE Pulse Logo">${emblem}\n</svg>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 64" width="520" height="128" fill="none" role="img" aria-label="NEPSE Pulse Logo">
  ${emblem}
  <text x="78" y="40" font-family="Plus Jakarta Sans, system-ui, -apple-system, sans-serif" font-size="28" font-weight="800" letter-spacing="-0.6" fill="#F1F5F9">NEPSE <tspan fill="#34D399">Pulse</tspan></text>
</svg>`;
}

export function downloadNepsePulseLogoSvg(includeWordmark = true): void {
  const svg = getNepsePulseLogoSvg(includeWordmark);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = includeWordmark ? 'nepse-pulse-logo.svg' : 'nepse-pulse-mark.svg';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Bespoke geometric NEPSE Pulse brand mark:
 * Himalayan upward ridge integrated with an emerald-to-cyan heartbeat/pulse wave.
 */
export function NepsePulseLogo({
  size = 46,
  showWordmark = true,
  markClassName,
  className = '',
}: NepsePulseLogoProps) {
  return (
    <span className={`inline-flex items-center gap-3 select-none ${className}`}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        style={markClassName ? undefined : { width: size, height: size }}
        className={`shrink-0 ${markClassName ?? ''}`}
      >
        <defs>
          <linearGradient id="np-mark-bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#14243B" />
            <stop offset="100%" stopColor="#0A1220" />
          </linearGradient>
          <linearGradient id="np-mark-ridge" x1="6" y1="48" x2="58" y2="14" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.28" />
            <stop offset="55%" stopColor="#06B6D4" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#34D399" stopOpacity="0.45" />
          </linearGradient>
          <linearGradient id="np-mark-pulse" x1="8" y1="44" x2="56" y2="14" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#10B981" />
            <stop offset="52%" stopColor="#14B8A6" />
            <stop offset="100%" stopColor="#22D3EE" />
          </linearGradient>
        </defs>
        <rect
          x="1.5"
          y="1.5"
          width="61"
          height="61"
          rx="16"
          fill="url(#np-mark-bg)"
          stroke="#253A59"
          strokeWidth="2"
        />
        {/* Upward Himalayan ridge */}
        <path d="M8 46 L21 29 L29 36 L41 19 L56 46 Z" fill="url(#np-mark-ridge)" />
        <path
          d="M21 29 L29 36 L41 19"
          fill="none"
          stroke="rgba(148,163,184,0.22)"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <path
          d="M36.5 25 L41 19 L45.2 26.5"
          fill="none"
          stroke="#67E8F9"
          strokeOpacity="0.38"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Heartbeat / pulse line soaring upward */}
        <path
          d="M8 40 L18.5 40 L23.5 31 L29 45.5 L36.5 21 L42.5 32 L48 24.5 L55.5 18"
          fill="none"
          stroke="url(#np-mark-pulse)"
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="55.5" cy="18" r="2.9" fill="#22D3EE" />
      </svg>

      {showWordmark && (
        <span className="font-display text-[21px] sm:text-[23px] font-extrabold tracking-tight text-[#F1F5F9] whitespace-nowrap leading-none">
          NEPSE{' '}
          <span className="bg-gradient-to-r from-[#34D399] to-[#22D3EE] bg-clip-text text-transparent">
            Pulse
          </span>
        </span>
      )}
    </span>
  );
}
