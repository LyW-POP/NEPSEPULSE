import { AlertCircle, CheckCircle2, FileSpreadsheet, Upload, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { StockRow } from '../types/market.ts';
import { fmtNumber, fmtPct, getToneClasses } from '../utils/format.ts';
import { parseMarketSheetText, SAMPLE_IMPORT_CSV } from '../utils/sheetParser.ts';
import { computeStockSignal } from '../utils/signals.ts';

interface MarketSheetImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (stocks: StockRow[], label: string) => void;
}

export function MarketSheetImportModal({
  isOpen,
  onClose,
  onImport,
}: MarketSheetImportModalProps) {
  const [rawText, setRawText] = useState('');
  const [sheetLabel, setSheetLabel] = useState('Imported NEPSE Sheet');
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const parsed = useMemo(() => {
    if (!rawText.trim()) return null;
    return parseMarketSheetText(rawText);
  }, [rawText]);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setRawText(content);
      const baseName = file.name.replace(/\.(csv|tsv|txt|json)$/i, '');
      if (baseName) setSheetLabel(baseName);
    };
    reader.onerror = () => {
      setFileError('Could not read the selected file. Please try pasting the table text instead.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCommit = () => {
    if (!parsed || parsed.stocks.length === 0) return;
    const cleanLabel = sheetLabel.trim() || 'Imported NEPSE Sheet';
    onImport(parsed.stocks, cleanLabel);
    setRawText('');
    setFileError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#04070E]/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-sheet-title"
      onClick={onClose}
    >
      <div
        className="bg-[#121A2B] border border-[#2E4163] rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#1F2D46] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileSpreadsheet className="w-5 h-5 text-[#22D3EE] shrink-0" />
            <div className="min-w-0">
              <h2 id="import-sheet-title" className="text-base font-bold text-[#F1F5F9]">
                Import / Paste Market Sheet
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Supports all ~280+ NEPSE companies via MeroLagani, ShareSansar, CSV, or JSON
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import dialog"
            className="p-1.5 rounded-md hover:bg-[#1D2942] text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto desk-scroll flex-1">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.tsv,.txt,.json"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold bg-[#182238] border border-[#2E4163] text-[#F1F5F9] hover:border-[#22D3EE]/50 rounded-lg transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#22D3EE]" />
                Upload CSV / JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  setRawText(SAMPLE_IMPORT_CSV);
                  setSheetLabel('Sample NEPSE Sheet');
                  setFileError(null);
                }}
                className="text-xs font-semibold text-[#34D399] hover:underline cursor-pointer"
              >
                Try sample rows
              </button>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="sheet-label-input" className="text-xs text-[#94A3B8]">
                Label:
              </label>
              <input
                id="sheet-label-input"
                type="text"
                value={sheetLabel}
                onChange={(e) => setSheetLabel(e.target.value)}
                className="w-44 h-9 px-2.5 text-xs bg-[#0B101B] border border-[#1F2D46] rounded-lg text-[#F1F5F9] focus:border-[#10B981]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="sheet-paste-area" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Paste rows or API JSON (<span className="font-mono text-[#CBD5E1]">Symbol, LTP, % Change, Open, High, Low, Qty, PClose</span>)
            </label>
            <textarea
              id="sheet-paste-area"
              rows={8}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={`Symbol\tLTP\t% Change\tOpen\tHigh\tLow\tQty\tPClose\nNABIL\t534.00\t1.14\t528.00\t537.50\t526.50\t164200\t528.00\n...`}
              className="w-full p-3 text-xs font-mono bg-[#0B101B] border border-[#1F2D46] rounded-lg text-[#F1F5F9] placeholder:text-[#475569] focus:border-[#10B981] leading-relaxed"
            />
          </div>

          {fileError && (
            <div className="flex items-center gap-2 text-xs text-[#FDA4AF] bg-[#F43F5E]/10 border border-[#F43F5E]/30 rounded-lg px-3 py-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 text-[#F43F5E]" />
              <span>{fileError}</span>
            </div>
          )}

          {parsed && parsed.error && (
            <div className="flex items-center gap-2 text-xs text-[#FDA4AF] bg-[#F43F5E]/10 border border-[#F43F5E]/30 rounded-lg px-3 py-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 text-[#F43F5E]" />
              <span>{parsed.error}</span>
            </div>
          )}

          {parsed && parsed.stocks.length > 0 && (
            <div className="border border-[#1F2D46] rounded-lg overflow-hidden">
              <div className="px-3.5 py-2 bg-[#10B981]/12 border-b border-[#10B981]/25 flex flex-wrap items-center justify-between gap-2 text-xs text-[#34D399]">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Detected {parsed.stocks.length} {parsed.stocks.length === 1 ? 'company' : 'companies'} ({parsed.detectedFormat.toUpperCase()})
                </span>
                {parsed.skippedRows > 0 && (
                  <span className="text-[#94A3B8]">
                    {parsed.skippedRows} skipped
                  </span>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px] border-collapse">
                  <thead>
                    <tr className="bg-[#0F172A] border-b border-[#1F2D46] text-[#94A3B8]">
                      <th className="py-1.5 px-3">Symbol</th>
                      <th className="py-1.5 px-3">Sector</th>
                      <th className="py-1.5 px-3 text-right">LTP</th>
                      <th className="py-1.5 px-3 text-right">% Move</th>
                      <th className="py-1.5 px-3 text-right">Signal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1F2D46]">
                    {parsed.stocks.slice(0, 5).map((s) => {
                      const sig = computeStockSignal(s);
                      return (
                        <tr key={s.symbol}>
                          <td className="py-1.5 px-3 font-mono font-bold text-[#F1F5F9]">{s.symbol}</td>
                          <td className="py-1.5 px-3 text-[#94A3B8]">{s.sector}</td>
                          <td className="py-1.5 px-3 text-right font-mono tabular-nums text-[#F1F5F9]">{fmtNumber(s.ltp)}</td>
                          <td className={`py-1.5 px-3 text-right font-mono tabular-nums font-semibold ${getToneClasses(s.changePct)}`}>
                            {fmtPct(s.changePct)}
                          </td>
                          <td className={`py-1.5 px-3 text-right font-semibold ${sig.textClass}`}>
                            {sig.label}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {parsed.stocks.length > 5 && (
                <p className="px-3.5 py-1.5 bg-[#0F172A] border-t border-[#1F2D46] text-[11px] text-[#64748B]">
                  + {parsed.stocks.length - 5} more ready to load (no row limit)
                </p>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[#1F2D46] bg-[#0F172A]/70 flex items-center justify-between gap-3">
          <p className="text-[11px] text-[#64748B]">
            Saved locally — zero API quota used.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3.5 text-xs font-medium text-[#CBD5E1] bg-[#182238] border border-[#2E4163] hover:bg-[#1D2942] rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!parsed || parsed.stocks.length === 0}
              onClick={handleCommit}
              className="h-9 px-4 text-xs font-semibold text-[#06131C] bg-gradient-to-r from-[#10B981] to-[#22D3EE] hover:from-[#34D399] hover:to-[#67E8F9] disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
            >
              {parsed && parsed.stocks.length > 0
                ? `Load ${parsed.stocks.length} Companies`
                : 'Load Sheet'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
