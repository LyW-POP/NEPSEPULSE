import { HelpCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface InfoTipProps {
  text: string;
  term?: string;
}

/**
 * Small accessible "?" tooltip explaining financial terms in plain English.
 */
export function InfoTip({ text, term }: InfoTipProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  return (
    <span
      ref={wrapRef}
      className="relative inline-flex items-center align-middle ml-1"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={term ? `Explain ${term}` : 'More info'}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="text-[#64748B] hover:text-[#22D3EE] focus:text-[#22D3EE] transition-colors cursor-pointer"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>

      {open && (
        <span
          role="tooltip"
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-50 w-56 rounded-lg bg-[#0F172A] border border-[#2E4163] text-[#CBD5E1] px-3 py-2 text-[11px] leading-snug font-sans font-normal shadow-2xl pointer-events-auto text-left whitespace-normal"
        >
          {term && <span className="font-semibold block text-[#F1F5F9] mb-0.5">{term}</span>}
          {text}
        </span>
      )}
    </span>
  );
}
