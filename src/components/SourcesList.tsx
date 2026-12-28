import { ExternalLink } from 'lucide-react';
import type { CitationSource } from '../types/market.ts';

interface SourcesListProps {
  sources: CitationSource[];
  label?: string;
}

export function SourcesList({ sources, label = 'Sources' }: SourcesListProps) {
  if (!sources || sources.length === 0) return null;

  return (
    <div className="pt-4 border-t border-[#1F2D46] flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#94A3B8]">
      <span className="font-medium text-[#CBD5E1] shrink-0">{label}</span>
      {sources.slice(0, 6).map((src, idx) => (
        <a
          key={`${src.url}-${idx}`}
          href={src.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[#22D3EE] hover:text-[#67E8F9] hover:underline whitespace-nowrap max-w-[220px]"
          title={src.title || src.url}
        >
          <span className="truncate">{src.domain || src.title || 'Reference'}</span>
          <ExternalLink className="w-3 h-3 shrink-0 opacity-75" />
        </a>
      ))}
    </div>
  );
}
