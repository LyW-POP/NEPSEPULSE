import {
  AlertCircle,
  CheckCircle2,
  Download,
  ImagePlus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { getShortCompanyName } from '../utils/companyDisplay.ts';
import {
  clearCustomLogos,
  type CustomLogoMap,
  downloadStarterLogoPackJson,
  getLogoPackStats,
  loadCustomLogos,
  parseLogoMapJson,
  SAMPLE_LOGO_MAP_JSON,
  saveCustomLogos,
} from '../utils/logoStore.ts';
import { CompanyBadge, useLogoPreferences } from './CompanyBadge.tsx';

interface LogoManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  companySymbols?: string[];
}

export function LogoManagerModal({
  isOpen,
  onClose,
  companySymbols = [],
}: LogoManagerModalProps) {
  const { customCount, logoVersion } = useLogoPreferences();
  const [rawJson, setRawJson] = useState('');
  const [recentUploaded, setRecentUploaded] = useState<CustomLogoMap>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const stats = useMemo(
    () => getLogoPackStats(companySymbols),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [companySymbols, logoVersion, isOpen],
  );

  const parsedJson = useMemo(() => {
    if (!rawJson.trim()) return null;
    return parseLogoMapJson(rawJson);
  }, [rawJson]);

  const jsonPreviewEntries = Object.entries(parsedJson?.map ?? {});
  const recentEntries = Object.entries(recentUploaded);

  if (!isOpen) return null;

  const handleJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setNotice(null);
    const reader = new FileReader();
    reader.onload = () => {
      setRawJson(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.onerror = () => {
      setErrorMsg('Could not read JSON file.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  /**
   * Multi-select PNG/SVG/JPG/WEBP files and immediately save them into
   * localStorage (`nepse_custom_logos`) keyed by filename (e.g. NABIL.png -> NABIL).
   */
  const handleImageFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setErrorMsg(null);
    setNotice(null);

    const added: CustomLogoMap = {};
    const skipped: string[] = [];

    for (const file of files) {
      if (file.size > 350_000) {
        skipped.push(`${file.name} (>350 KB)`);
        continue;
      }
      const sym = file.name
        .replace(/\.(svg|png|jpe?g|webp|gif)$/i, '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '');
      if (!sym) {
        skipped.push(file.name);
        continue;
      }
      const dataUrl = await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(file);
      });
      if (dataUrl) {
        added[sym] = dataUrl;
      } else {
        skipped.push(file.name);
      }
    }

    const addedCount = Object.keys(added).length;
    if (addedCount > 0) {
      const merged: CustomLogoMap = { ...loadCustomLogos(), ...added };
      saveCustomLogos(merged);
      setRecentUploaded((prev) => ({ ...prev, ...added }));
      setNotice(
        `Saved ${addedCount} logo${addedCount === 1 ? '' : 's'} into browser storage (nepse_custom_logos).`,
      );
    }
    if (skipped.length > 0) {
      setErrorMsg(`Skipped ${skipped.slice(0, 3).join(', ')}${skipped.length > 3 ? ` +${skipped.length - 3} more` : ''}.`);
    }
    e.target.value = '';
  };

  const handleSaveJson = () => {
    if (jsonPreviewEntries.length === 0 || !parsedJson) return;
    const merged: CustomLogoMap = { ...loadCustomLogos(), ...parsedJson.map };
    saveCustomLogos(merged);
    setRecentUploaded((prev) => ({ ...prev, ...parsedJson.map }));
    setRawJson('');
    setErrorMsg(null);
    setNotice(
      `Saved ${jsonPreviewEntries.length} logo${jsonPreviewEntries.length === 1 ? '' : 's'} from JSON into browser storage.`,
    );
  };

  const handleDownloadStarter = () => {
    downloadStarterLogoPackJson();
    setNotice('Downloaded nepse-logo-starter-pack.json with 13 built-in SVG bank & company marks.');
    setErrorMsg(null);
  };

  const handleClear = () => {
    clearCustomLogos();
    setRecentUploaded({});
    setRawJson('');
    setErrorMsg(null);
    setNotice('Cleared all custom logos from browser storage.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#04070E]/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="logo-manager-title"
      onClick={onClose}
    >
      <div
        className="bg-[#121A2B] border border-[#2E4163] rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#1F2D46] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <ImagePlus className="w-5 h-5 text-[#34D399] shrink-0" />
            <div className="min-w-0">
              <h2 id="logo-manager-title" className="text-base font-bold text-[#F1F5F9]">
                Logo Pack &amp; Settings
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Manage bank &amp; company badges saved in <span className="font-mono text-[#CBD5E1]">nepse_custom_logos</span> or <span className="font-mono text-[#CBD5E1]">public/logos/</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close logo manager"
            className="p-1.5 rounded-md hover:bg-[#1D2942] text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto desk-scroll flex-1">
          {/* Live Logo Pack Status Indicator */}
          <div className="bg-[#0B101B] border border-[#1F2D46] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-[#F1F5F9] font-mono tabular-nums">
                Logo Pack:{' '}
                <span className="text-[#34D399]">{stats.loadedCount}</span>
                <span className="text-[#64748B]">/{stats.totalCount}</span>{' '}
                <span className="font-sans font-medium text-[#94A3B8]">loaded</span>
              </p>
              <p className="text-[11px] text-[#64748B] mt-0.5 font-mono tabular-nums">
                {stats.customCount} custom · {stats.publicFileCount} public/logos · {stats.builtinCount} built-in starter
              </p>
            </div>

            <button
              type="button"
              onClick={handleDownloadStarter}
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold bg-[#182238] border border-[#2E4163] text-[#22D3EE] hover:border-[#22D3EE]/60 hover:text-[#67E8F9] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download Logo Starter Pack (JSON)
            </button>
          </div>

          {/* Primary Actions: Multi-file auto-save upload & JSON upload */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={imageInputRef}
                type="file"
                multiple
                accept=".svg,.png,.jpg,.jpeg,.webp,.gif"
                onChange={(e) => void handleImageFiles(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold bg-gradient-to-r from-[#10B981]/20 to-[#22D3EE]/20 border border-[#34D399]/50 text-[#F1F5F9] hover:border-[#34D399] rounded-lg transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#34D399]" />
                Upload PNG/SVG Files
              </button>

              <input
                ref={jsonInputRef}
                type="file"
                accept=".json,.txt"
                onChange={handleJsonFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => jsonInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold bg-[#182238] border border-[#2E4163] text-[#CBD5E1] hover:border-[#22D3EE]/50 rounded-lg transition-colors cursor-pointer"
              >
                Import JSON File
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setRawJson(SAMPLE_LOGO_MAP_JSON);
                setErrorMsg(null);
              }}
              className="text-xs font-semibold text-[#22D3EE] hover:underline cursor-pointer"
            >
              Load sample JSON
            </button>
          </div>

          <p className="text-[11px] text-[#64748B] leading-relaxed">
            Name files by ticker (e.g. <span className="font-mono text-[#CBD5E1]">NABIL.png</span>, <span className="font-mono text-[#CBD5E1]">GBIME.svg</span>) and multi-select them above—they save directly into your browser keyed by symbol.
          </p>

          {errorMsg && (
            <div className="flex items-center gap-2 text-xs text-[#FDA4AF] bg-[#F43F5E]/10 border border-[#F43F5E]/30 rounded-lg px-3 py-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 text-[#F43F5E]" />
              <span>{errorMsg}</span>
            </div>
          )}

          {notice && (
            <div className="flex items-center gap-2 text-xs text-[#34D399] bg-[#10B981]/10 border border-[#10B981]/30 rounded-lg px-3 py-2">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {recentEntries.length > 0 && (
            <div className="border border-[#10B981]/30 rounded-lg p-3.5 bg-[#10B981]/5 space-y-2">
              <p className="text-xs font-semibold text-[#34D399] inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Saved to Custom Logos ({recentEntries.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {recentEntries.slice(0, 12).map(([sym, url]) => (
                  <div
                    key={`saved-${sym}`}
                    className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#121A2B] border border-[#1F2D46]"
                  >
                    <CompanyBadge symbol={sym} overrideUrl={url} forceVisible size="sm" />
                    <span className="font-mono text-[11px] font-bold text-[#F1F5F9]">{sym}</span>
                  </div>
                ))}
                {recentEntries.length > 12 && (
                  <span className="text-[11px] text-[#64748B] self-center">
                    +{recentEntries.length - 12} more
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="pt-1 border-t border-[#1F2D46]">
            <label htmlFor="logo-map-textarea" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Or Paste Logo Map JSON (<span className="font-mono text-[#CBD5E1]">{"{ \"NABIL\": \"https://...\", \"NICA\": \"data:image/...\" }"}</span>)
            </label>
            <textarea
              id="logo-map-textarea"
              rows={5}
              value={rawJson}
              onChange={(e) => setRawJson(e.target.value)}
              placeholder={`{\n  "NABIL": "https://example.com/nabil.png",\n  "NICA": "data:image/png;base64,..."\n}`}
              className="w-full p-3 text-xs font-mono bg-[#0B101B] border border-[#1F2D46] rounded-lg text-[#F1F5F9] placeholder:text-[#475569] focus:border-[#10B981] leading-relaxed"
            />
          </div>

          {parsedJson?.error && (
            <div className="flex items-center gap-2 text-xs text-[#FDA4AF] bg-[#F43F5E]/10 border border-[#F43F5E]/30 rounded-lg px-3 py-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 text-[#F43F5E]" />
              <span>{parsedJson.error}</span>
            </div>
          )}

          {jsonPreviewEntries.length > 0 && (
            <div className="border border-[#1F2D46] rounded-lg p-3.5 bg-[#0F172A]/60 space-y-2.5">
              <p className="text-xs font-semibold text-[#22D3EE] inline-flex items-center gap-1.5">
                JSON Preview ({jsonPreviewEntries.length} ready to save)
              </p>
              <div className="flex flex-wrap gap-2">
                {jsonPreviewEntries.slice(0, 12).map(([sym, url]) => (
                  <div
                    key={sym}
                    className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#121A2B] border border-[#1F2D46]"
                  >
                    <CompanyBadge symbol={sym} overrideUrl={url} forceVisible size="sm" />
                    <span className="font-mono text-[11px] font-bold text-[#F1F5F9]">{sym}</span>
                    <span className="text-[10px] text-[#64748B] truncate max-w-[90px]">
                      {getShortCompanyName(sym)}
                    </span>
                  </div>
                ))}
                {jsonPreviewEntries.length > 12 && (
                  <span className="text-[11px] text-[#64748B] self-center">
                    +{jsonPreviewEntries.length - 12} more
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[#1F2D46] bg-[#0F172A]/70 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleClear}
            disabled={customCount === 0}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-[#FB7185] bg-[#F43F5E]/10 border border-[#F43F5E]/30 hover:bg-[#F43F5E]/20 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Custom Logos{customCount > 0 ? ` (${customCount})` : ''}
          </button>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3.5 text-xs font-medium text-[#CBD5E1] bg-[#182238] border border-[#2E4163] hover:bg-[#1D2942] rounded-lg cursor-pointer"
            >
              Done
            </button>
            {jsonPreviewEntries.length > 0 && (
              <button
                type="button"
                onClick={handleSaveJson}
                className="h-9 px-4 text-xs font-semibold text-[#06131C] bg-gradient-to-r from-[#10B981] to-[#22D3EE] hover:from-[#34D399] hover:to-[#67E8F9] rounded-lg cursor-pointer whitespace-nowrap"
              >
                Save {jsonPreviewEntries.length} from JSON
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
