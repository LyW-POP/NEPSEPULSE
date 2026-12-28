import { GoogleGenAI } from '@google/genai';
import type {
  CitationSource,
  CompanyAnalysis,
  ForecastBand,
  ForecastDirection,
  MarketPhase,
  MarketSnapshot,
  StockRow,
} from '../src/types/market.ts';
import { getNepseSessionStatus } from '../src/utils/nepseSession.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.',
    ) as Error & { status?: number; code?: string };
    err.status = 500;
    err.code = 'MISSING_API_KEY';
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'source';
  }
}

function extractCitations(interaction: unknown): CitationSource[] {
  const seen = new Set<string>();
  const sources: CitationSource[] = [];
  const steps = (interaction as { steps?: Array<Record<string, unknown>> })?.steps ?? [];
  for (const step of steps) {
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content as Array<Record<string, unknown>>) {
        if (block?.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations as Array<Record<string, unknown>>) {
            const url = typeof ann?.url === 'string' ? ann.url : '';
            if (ann?.type === 'url_citation' && url && !seen.has(url)) {
              seen.add(url);
              sources.push({
                url,
                title: typeof ann.title === 'string' ? ann.title : undefined,
                domain: getDomain(url),
              });
            }
          }
        }
      }
    }
  }
  return sources.slice(0, 12);
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const text = raw.trim();
  // Try fenced JSON block first
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    try {
      const parsed = JSON.parse(fenceMatch[1].trim());
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // fall through to balanced brace scanner
    }
  }

  // Try direct parse
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // fall through to balanced brace scanner
  }

  // Balanced brace scan for first top-level JSON object
  const start = text.indexOf('{');
  if (start === -1) {
    throw new Error('Model response did not contain a valid JSON object.');
  }
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
    } else {
      if (ch === '"') inString = true;
      else if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          const candidate = text.slice(start, i + 1);
          return JSON.parse(candidate) as Record<string, unknown>;
        }
      }
    }
  }
  throw new Error('Could not parse JSON object from model response.');
}

function toNum(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const cleaned = value.replace(/[^0-9.\-]/g, '');
    const n = Number(cleaned);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function toStr(value: unknown, fallback = ''): string {
  if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return fallback;
}

function toDirection(value: unknown): ForecastDirection {
  const s = String(value ?? '').toLowerCase();
  if (s.includes('up') || s.includes('bull') || s.includes('gain') || s.includes('rise')) return 'Up';
  if (s.includes('down') || s.includes('bear') || s.includes('fall') || s.includes('drop')) return 'Down';
  return 'Sideways';
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((v) => String(v ?? '').trim()).filter(Boolean).slice(0, 6);
}

function normalizeForecast(raw: unknown, defaultBase: number, defaultHorizon: string): ForecastBand {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const base = toNum(obj.expectedBase, defaultBase);
  const low = toNum(obj.expectedLow, Number((base * 0.985).toFixed(2)));
  const high = toNum(obj.expectedHigh, Number((base * 1.015).toFixed(2)));
  const sortedLow = Math.min(low, base, high);
  const sortedHigh = Math.max(low, base, high);
  const ref = defaultBase > 0 ? defaultBase : base || 1;
  const pct = (v: number) => Number((((v - ref) / ref) * 100).toFixed(2));
  const confRaw = toNum(obj.confidencePct, 58);

  return {
    horizonLabel: toStr(obj.horizonLabel, defaultHorizon),
    direction: toDirection(obj.direction),
    expectedLow: Number(sortedLow.toFixed(2)),
    expectedBase: Number(base.toFixed(2)),
    expectedHigh: Number(sortedHigh.toFixed(2)),
    expectedChangeLowPct:
      typeof obj.expectedChangeLowPct === 'number' ? Number(obj.expectedChangeLowPct.toFixed(2)) : pct(sortedLow),
    expectedChangeBasePct:
      typeof obj.expectedChangeBasePct === 'number' ? Number(obj.expectedChangeBasePct.toFixed(2)) : pct(base),
    expectedChangeHighPct:
      typeof obj.expectedChangeHighPct === 'number' ? Number(obj.expectedChangeHighPct.toFixed(2)) : pct(sortedHigh),
    confidencePct: Math.max(25, Math.min(90, Math.round(confRaw))),
    summary: toStr(obj.summary, 'Balanced volatility expected based on recent NEPSE turnover and sector sentiment.'),
    catalysts: toStringArray(obj.catalysts),
    risks: toStringArray(obj.risks),
  };
}

function formatApiError(err: unknown): { status: number; code: string; message: string; retryable: boolean } {
  const e = err as { status?: number; code?: string; message?: string };
  const msg = e?.message || 'Failed to reach market data service.';
  if (e?.code === 'MISSING_API_KEY') {
    return { status: 500, code: 'MISSING_API_KEY', message: msg, retryable: false };
  }
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || e?.status === 403) {
    return {
      status: 403,
      code: 'API_KEY_ERROR',
      message: 'Gemini API access was rejected. Please check your GEMINI_API_KEY in Settings > Secrets.',
      retryable: false,
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || e?.status === 429) {
    return {
      status: 429,
      code: 'RATE_LIMITED',
      message: 'Request quota reached temporarily. Please wait a moment and try refreshing again.',
      retryable: true,
    };
  }
  return {
    status: e?.status && e.status >= 400 && e.status < 600 ? e.status : 502,
    code: 'UPSTREAM_ERROR',
    message: msg,
    retryable: true,
  };
}

async function runGroundedInteraction(prompt: string, systemInstruction: string): Promise<{
  parsed: Record<string, unknown>;
  sources: CitationSource[];
}> {
  const ai = getGeminiClient();
  let lastErr: unknown;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        input: prompt,
        tools: [{ type: 'google_search' }],
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const rawText = interaction.output_text ?? '';
      if (!rawText.trim()) {
        throw new Error('Empty response received from Gemini search grounding.');
      }

      const parsed = extractJsonObject(rawText);
      const sources = extractCitations(interaction);
      return { parsed, sources };
    } catch (err) {
      lastErr = err;
      const e = err as { status?: number; code?: string; message?: string };
      if (e?.code === 'MISSING_API_KEY' || e?.status === 403 || e?.status === 400) {
        break;
      }
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 800));
      }
    }
  }

  throw lastErr;
}

export async function fetchLiveMarketSnapshot(): Promise<MarketSnapshot> {
  const session = getNepseSessionStatus();
  const isLive = session.phase === 'live' || session.phase === 'pre-open';

  const systemInstruction = `You are a quantitative Nepal Stock Exchange (NEPSE) market desk analyst.
Use Google Search to retrieve the latest real NEPSE index values, sub-indices, turnover, recent daily trend, and current prices of heavily traded listed companies across sectors (from ShareSansar, MeroLagani, NepseAlpha, or official NEPSE news).
Always respond with ONLY a single valid JSON object inside a \`\`\`json code fence—no extra commentary outside the code fence.
Be grounded and factual with the numbers you find. Never invent absurd or out-of-band prices; verify realistic NPR share prices and NEPSE index levels from search results.
For predictions, provide realistic probabilistic daily NEPSE bands (typically ±0.4% to ±2.2%) and individual stock bands based on recent momentum, liquidity, sector trend, and news.`;

  const prompt = `Current Nepal time: ${session.nptDayOfWeek}, ${session.nptDateFormatted} ${session.nptFormatted} (Market phase: ${session.label}).

Search for the latest Nepal Stock Exchange (NEPSE) market summary, live or most recent official close from sharesansar.com / merolagani.com / nepsealpha.com, including:
1. NEPSE Index, Sensitive Index, Float Index, Sensitive Float Index (value, change, % change, open, high, low).
2. Total turnover (in NPR formatted like "Rs. 4.31 Billion"), total traded shares, total transactions, advancers, decliners, unchanged.
3. Recent NEPSE index closing series (8 to 12 recent trading date points you can verify or infer sequentially ending on the latest date).
4. A diverse live/latest market sheet of **18 to 24 prominent NEPSE listed stocks** across major sectors: Commercial Banks (e.g., NABIL, NICA, GBIME, SCB, EBL, SANIMA), Hydropower (e.g., UPPER, CHCL, API, SHPC, NHPC), Life & Non-Life Insurance (e.g., NLIC, LICN, SICL), Microfinance (e.g., CBBL, NUBL), Development Banks (e.g., MNBBL, GBBL), Finance (e.g., MFIL), Manufacturing (e.g., SHIVM, HDL), Hotels & Tourism (e.g., SHL), Investment (e.g., CIT, HIDCL), Others (e.g., NTC). Verify latest traded prices (LTP), day change, % change, open, high, low, volume from search results.
5. ${isLive ? "Today's remaining intraday" : 'Next trading session'} probabilistic AI forecast for the NEPSE index (expectedLow, expectedBase, expectedHigh, direction: "Up"|"Down"|"Sideways", confidencePct 35-80, summary, catalysts array, risks array).

Return strictly this JSON structure:
\`\`\`json
{
  "asOfDateLabel": "e.g. Fri, Dec 25, 2026 Close (or Live)",
  "marketSummary": "2 concise sentences on current NEPSE market breadth, liquidity, and sentiment.",
  "indexData": {
    "nepse": { "name": "NEPSE Index", "value": 0, "change": 0, "changePct": 0, "open": 0, "high": 0, "low": 0 },
    "sensitive": { "name": "Sensitive Index", "value": 0, "change": 0, "changePct": 0 },
    "float": { "name": "Float Index", "value": 0, "change": 0, "changePct": 0 },
    "sensitiveFloat": { "name": "Sensitive Float", "value": 0, "change": 0, "changePct": 0 },
    "totalTurnoverNpr": "Rs. 0.00 Billion",
    "totalTradedShares": "0",
    "totalTransactions": "0",
    "advancers": 0,
    "decliners": 0,
    "unchanged": 0
  },
  "indexHistory": [
    { "date": "Dec 12", "value": 0 }
  ],
  "dailyForecast": {
    "horizonLabel": "${isLive ? "Today's Session Outlook" : 'Next Session Outlook'}",
    "direction": "Up",
    "expectedLow": 0,
    "expectedBase": 0,
    "expectedHigh": 0,
    "confidencePct": 58,
    "summary": "Concise rationale grounded in recent liquidity, banking/hydro rotation, and market news.",
    "catalysts": ["..."],
    "risks": ["..."]
  },
  "stocks": [
    {
      "symbol": "NABIL",
      "companyName": "Nabil Bank Limited",
      "sector": "Commercial Banks",
      "ltp": 0,
      "change": 0,
      "changePct": 0,
      "open": 0,
      "high": 0,
      "low": 0,
      "volume": 0,
      "directionBias": "Up",
      "expectedRangeLow": 0,
      "expectedRangeHigh": 0,
      "confidencePct": 60,
      "note": "Brief 6-10 word outlook driver"
    }
  ]
}
\`\`\``;

  const { parsed, sources } = await runGroundedInteraction(prompt, systemInstruction);

  const rawIndex = (parsed.indexData ?? {}) as Record<string, unknown>;
  const rawNepse = (rawIndex.nepse ?? {}) as Record<string, unknown>;
  const nepseValue = toNum(rawNepse.value, 0);

  if (nepseValue <= 0) {
    throw new Error('Could not verify a valid NEPSE index value from live search results.');
  }

  const normalizeMetric = (obj: unknown, name: string) => {
    const m = (obj ?? {}) as Record<string, unknown>;
    return {
      name,
      value: Number(toNum(m.value, 0).toFixed(2)),
      change: Number(toNum(m.change, 0).toFixed(2)),
      changePct: Number(toNum(m.changePct, 0).toFixed(2)),
      open: m.open !== undefined ? Number(toNum(m.open, 0).toFixed(2)) : undefined,
      high: m.high !== undefined ? Number(toNum(m.high, 0).toFixed(2)) : undefined,
      low: m.low !== undefined ? Number(toNum(m.low, 0).toFixed(2)) : undefined,
    };
  };

  const rawHistory = Array.isArray(parsed.indexHistory) ? parsed.indexHistory : [];
  const indexHistory = rawHistory
    .map((pt) => {
      const p = (pt ?? {}) as Record<string, unknown>;
      return {
        date: toStr(p.date, ''),
        value: Number(toNum(p.value, 0).toFixed(2)),
      };
    })
    .filter((p) => p.date && p.value > 0);

  const rawStocks = Array.isArray(parsed.stocks) ? parsed.stocks : [];
  const stocks: StockRow[] = rawStocks
    .map((st) => {
      const s = (st ?? {}) as Record<string, unknown>;
      const ltp = Number(toNum(s.ltp, 0).toFixed(2));
      const lowRange = toNum(s.expectedRangeLow, Number((ltp * 0.98).toFixed(2)));
      const highRange = toNum(s.expectedRangeHigh, Number((ltp * 1.02).toFixed(2)));
      return {
        symbol: toStr(s.symbol, '').toUpperCase(),
        companyName: toStr(s.companyName, toStr(s.symbol, '').toUpperCase()),
        sector: toStr(s.sector, 'Others'),
        ltp,
        change: Number(toNum(s.change, 0).toFixed(2)),
        changePct: Number(toNum(s.changePct, 0).toFixed(2)),
        open: Number(toNum(s.open, ltp).toFixed(2)),
        high: Number(toNum(s.high, ltp).toFixed(2)),
        low: Number(toNum(s.low, ltp).toFixed(2)),
        volume: Math.max(0, Math.round(toNum(s.volume, 0))),
        directionBias: toDirection(s.directionBias),
        expectedRangeLow: Number(Math.min(lowRange, highRange).toFixed(2)),
        expectedRangeHigh: Number(Math.max(lowRange, highRange).toFixed(2)),
        confidencePct: Math.max(30, Math.min(88, Math.round(toNum(s.confidencePct, 55)))),
        note: toStr(s.note, ''),
      };
    })
    .filter((s) => s.symbol && s.ltp > 0);

  const dailyForecast = normalizeForecast(
    parsed.dailyForecast,
    nepseValue,
    isLive ? "Today's Session Outlook" : 'Next Session Outlook',
  );

  return {
    fetchedAt: new Date().toISOString(),
    sessionPhaseAtFetch: session.phase as MarketPhase,
    asOfDateLabel: toStr(parsed.asOfDateLabel, `${session.nptDateFormatted} (${session.label})`),
    sourceStatus: 'live-grounded',
    indexData: {
      nepse: normalizeMetric(rawIndex.nepse, 'NEPSE Index'),
      sensitive: normalizeMetric(rawIndex.sensitive, 'Sensitive Index'),
      float: normalizeMetric(rawIndex.float, 'Float Index'),
      sensitiveFloat: normalizeMetric(rawIndex.sensitiveFloat, 'Sensitive Float'),
      totalTurnoverNpr: toStr(rawIndex.totalTurnoverNpr, 'N/A'),
      totalTradedShares: toStr(rawIndex.totalTradedShares, 'N/A'),
      totalTransactions: toStr(rawIndex.totalTransactions, 'N/A'),
      advancers: rawIndex.advancers !== undefined ? Math.max(0, Math.round(toNum(rawIndex.advancers, 0))) : undefined,
      decliners: rawIndex.decliners !== undefined ? Math.max(0, Math.round(toNum(rawIndex.decliners, 0))) : undefined,
      unchanged: rawIndex.unchanged !== undefined ? Math.max(0, Math.round(toNum(rawIndex.unchanged, 0))) : undefined,
    },
    indexHistory,
    dailyForecast,
    stocks,
    sources,
    marketSummary: toStr(parsed.marketSummary, 'Latest grounded NEPSE market summary retrieved from web sources.'),
  };
}

export async function fetchCompanyAnalysis(symbolRaw: string): Promise<CompanyAnalysis> {
  const symbol = symbolRaw.trim().toUpperCase();
  const session = getNepseSessionStatus();
  const isLive = session.phase === 'live' || session.phase === 'pre-open';

  const systemInstruction = `You are a senior equity research analyst specializing in the Nepal Stock Exchange (NEPSE).
Use Google Search to fetch the real latest share price, 52-week high/low, fundamentals (EPS, P/E, book value, dividend/bonus history, quarterly reports), recent rallies/pullbacks, and news for the requested NEPSE listed company from ShareSansar, MeroLagani, NepseAlpha, and Nepali financial news.
Respond with ONLY a single valid JSON object inside a \`\`\`json code fence—no extra text outside it.
Be honest and transparent about historical data granularity in "historyBasisNote" (e.g., stating whether series points represent verified checkpoint closes from public summaries and reports).
Provide realistic, calibrated NPR forecast price bands grounded in NEPSE daily price limits and stock volatility.`;

  const prompt = `Current Nepal time: ${session.nptDayOfWeek}, ${session.nptDateFormatted} ${session.nptFormatted} (Market phase: ${session.label}).
Target NEPSE Ticker Symbol: ${symbol}

Search thoroughly for "${symbol} share price NEPSE sharesansar merolagani history dividend 52 week high low" and retrieve:
1. Full company name, NEPSE sector, latest traded price (LTP), day change, % change, open, high, low, previous close, volume, turnover.
2. 52-week high & low, EPS, P/E ratio, book value, market cap (NPR), most recent dividend/bonus/right share announcement.
3. Historical closing trajectory across 12 to 18 chronological points spanning the past ~1 year (include recent weekly/monthly points so 1W, 1M, 3M, 6M, and 1Y views have clear realistic progression anchored to real verified checkpoints like 52W high/low, recent closes, and current LTP). Mark key event labels on points where news/earnings/dividend adjustments happened.
4. Recent ups and downs ("swingEvents"): 4 to 6 notable rallies, pullbacks, dividend adjustments, or volume spikes with date label, direction ("Up"|"Down"|"Flat"), magnitude label (e.g., "+11.4%" or "-Rs. 42"), short title, and plain-language context.
5. Two probabilistic forecasts:
   - "forecastToday": ${isLive ? "Today's remaining session" : 'Next trading session'} expected NPR price range (low, base, high), direction ("Up"|"Down"|"Sideways"), confidencePct (35-82), summary, catalysts, risks.
   - "forecast5Day": Next 5 trading sessions expected NPR price range.
6. Clear fundamentals summary (2-3 sentences).

Return strictly this JSON structure:
\`\`\`json
{
  "symbol": "${symbol}",
  "companyName": "Full Legal Company Name",
  "sector": "Sector Name",
  "asOfDateLabel": "e.g. Dec 25, 2026 Close",
  "quote": {
    "ltp": 0,
    "change": 0,
    "changePct": 0,
    "open": 0,
    "high": 0,
    "low": 0,
    "previousClose": 0,
    "volume": 0,
    "turnoverNpr": "Rs. ..."
  },
  "stats52Week": {
    "high52w": 0,
    "low52w": 0,
    "peRatio": "N/A",
    "eps": "N/A",
    "bookValue": "N/A",
    "marketCapNpr": "N/A",
    "recentDividend": "N/A"
  },
  "historyBasisNote": "Brief transparent note describing which verified checkpoints and reports anchor this historical chart.",
  "historicalSeries": [
    { "date": "Jan 26", "close": 0, "event": "Optional short note" }
  ],
  "swingEvents": [
    {
      "dateLabel": "Dec 2026",
      "direction": "Up",
      "magnitudeLabel": "+6.2%",
      "title": "Short swing headline",
      "context": "1-2 sentences explaining why it moved up or down."
    }
  ],
  "forecastToday": {
    "horizonLabel": "${isLive ? "Today's Session Outlook" : 'Next Session Outlook'}",
    "direction": "Up",
    "expectedLow": 0,
    "expectedBase": 0,
    "expectedHigh": 0,
    "confidencePct": 58,
    "summary": "...",
    "catalysts": ["..."],
    "risks": ["..."]
  },
  "forecast5Day": {
    "horizonLabel": "5-Session Outlook",
    "direction": "Sideways",
    "expectedLow": 0,
    "expectedBase": 0,
    "expectedHigh": 0,
    "confidencePct": 51,
    "summary": "...",
    "catalysts": ["..."],
    "risks": ["..."]
  },
  "fundamentalsSummary": "..."
}
\`\`\``;

  const { parsed, sources } = await runGroundedInteraction(prompt, systemInstruction);

  const rawQuote = (parsed.quote ?? {}) as Record<string, unknown>;
  const ltp = Number(toNum(rawQuote.ltp, 0).toFixed(2));
  if (ltp <= 0) {
    throw new Error(`Could not find a verified NEPSE share price for "${symbol}". Please double-check the ticker symbol.`);
  }

  const raw52 = (parsed.stats52Week ?? {}) as Record<string, unknown>;
  const rawSeries = Array.isArray(parsed.historicalSeries) ? parsed.historicalSeries : [];
  const historicalSeries = rawSeries
    .map((pt) => {
      const p = (pt ?? {}) as Record<string, unknown>;
      return {
        date: toStr(p.date, ''),
        close: Number(toNum(p.close, 0).toFixed(2)),
        event: p.event ? toStr(p.event, '') : undefined,
      };
    })
    .filter((p) => p.date && p.close > 0);

  const rawSwings = Array.isArray(parsed.swingEvents) ? parsed.swingEvents : [];
  const swingEvents = rawSwings
    .map((ev) => {
      const e = (ev ?? {}) as Record<string, unknown>;
      const dirRaw = String(e.direction ?? '').toLowerCase();
      const direction: 'Up' | 'Down' | 'Flat' = dirRaw.includes('up')
        ? 'Up'
        : dirRaw.includes('down')
          ? 'Down'
          : 'Flat';
      return {
        dateLabel: toStr(e.dateLabel, 'Recent'),
        direction,
        magnitudeLabel: toStr(e.magnitudeLabel, '0%'),
        title: toStr(e.title, 'Price swing'),
        context: toStr(e.context, ''),
      };
    })
    .filter((e) => e.title);

  return {
    symbol: toStr(parsed.symbol, symbol).toUpperCase(),
    companyName: toStr(parsed.companyName, symbol),
    sector: toStr(parsed.sector, 'NEPSE Listed'),
    fetchedAt: new Date().toISOString(),
    asOfDateLabel: toStr(parsed.asOfDateLabel, `${session.nptDateFormatted} (${session.label})`),
    sessionPhaseAtFetch: session.phase,
    sourceStatus: 'live-grounded',
    quote: {
      ltp,
      change: Number(toNum(rawQuote.change, 0).toFixed(2)),
      changePct: Number(toNum(rawQuote.changePct, 0).toFixed(2)),
      open: Number(toNum(rawQuote.open, ltp).toFixed(2)),
      high: Number(toNum(rawQuote.high, ltp).toFixed(2)),
      low: Number(toNum(rawQuote.low, ltp).toFixed(2)),
      previousClose: Number(toNum(rawQuote.previousClose, ltp).toFixed(2)),
      volume: Math.max(0, Math.round(toNum(rawQuote.volume, 0))),
      turnoverNpr: rawQuote.turnoverNpr ? toStr(rawQuote.turnoverNpr, '') : undefined,
    },
    stats52Week: {
      high52w: Number(toNum(raw52.high52w, Math.max(ltp, toNum(rawQuote.high, ltp))).toFixed(2)),
      low52w: Number(toNum(raw52.low52w, Math.min(ltp, toNum(rawQuote.low, ltp))).toFixed(2)),
      peRatio: toStr(raw52.peRatio, 'N/A'),
      eps: toStr(raw52.eps, 'N/A'),
      bookValue: toStr(raw52.bookValue, 'N/A'),
      marketCapNpr: toStr(raw52.marketCapNpr, 'N/A'),
      recentDividend: toStr(raw52.recentDividend, 'N/A'),
    },
    historyBasisNote: toStr(
      parsed.historyBasisNote,
      'Series points combine verified recent closes and public summary checkpoints retrieved via web search.',
    ),
    historicalSeries,
    swingEvents,
    forecastToday: normalizeForecast(
      parsed.forecastToday,
      ltp,
      isLive ? "Today's Session Outlook" : 'Next Session Outlook',
    ),
    forecast5Day: normalizeForecast(parsed.forecast5Day, ltp, '5-Session Outlook'),
    fundamentalsSummary: toStr(parsed.fundamentalsSummary, 'Fundamentals summary derived from recent public disclosures.'),
    sources,
  };
}

export interface ExplainForecastInput {
  symbol: string;
  companyName: string;
  sector: string;
  ltp: number;
  changePct: number;
  nextHorizonLabel: string;
  nextGuessLabel: string;
  nextMid: number;
  nextHigh: number;
  nextHighPct: number;
  nextLow: number;
  nextLowPct: number;
  fiveDayGuessLabel: string;
  fiveDayMid: number;
  fiveDayHigh: number;
  fiveDayHighPct: number;
  fiveDayLow: number;
  fiveDayLowPct: number;
}

/**
 * On-demand plain-English rewrite of a stock's local forecast numbers into exactly 2 short sentences.
 * Called strictly on user button click — never automatically on page load.
 */
export async function explainCompanyForecastSimply(
  input: ExplainForecastInput,
): Promise<{ explanation: string; disclaimer: string }> {
  const ai = getGeminiClient();

  const fmt = (n: number) => Number.isFinite(n) ? n.toFixed(2) : '0.00';
  const fmtSignPct = (n: number) => `${n >= 0 ? '+' : ''}${Number.isFinite(n) ? n.toFixed(2) : '0.00'}%`;

  const prompt = [
    `Stock: ${input.symbol} (${input.companyName}) — Sector: ${input.sector}`,
    `Current Price: Rs. ${fmt(input.ltp)} (last change: ${fmtSignPct(input.changePct)})`,
    `${input.nextHorizonLabel}: ${input.nextGuessLabel}, midpoint ~Rs. ${fmt(input.nextMid)}, possible high Rs. ${fmt(input.nextHigh)} (${fmtSignPct(input.nextHighPct)}), possible low Rs. ${fmt(input.nextLow)} (${fmtSignPct(input.nextLowPct)})`,
    `Next 5 Sessions: ${input.fiveDayGuessLabel}, midpoint ~Rs. ${fmt(input.fiveDayMid)}, best case Rs. ${fmt(input.fiveDayHigh)} (${fmtSignPct(input.fiveDayHighPct)}), worst case Rs. ${fmt(input.fiveDayLow)} (${fmtSignPct(input.fiveDayLowPct)})`,
    '',
    'Write exactly 2 short, friendly sentences for a complete beginner explaining what these numbers mean in everyday English.',
    'Do not use jargon (no RSI, EMA, SMA, volatility, support, resistance, bullish, bearish, or technical analysis).',
    'Include the Rupee figures naturally so the reader knows what to expect if it goes up or down.',
  ].join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: prompt,
    system_instruction:
      'You explain Nepal Stock Exchange (NEPSE) price estimates to first-time investors in exactly 2 short, clear, plain-English sentences. Never promise profits or give buy/sell orders.',
    generation_config: {
      thinking_level: 'low',
    },
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('AI did not return an explanation. Please try again.');
  }

  return {
    explanation: text,
    disclaimer: 'Not financial advice — rough estimate only based on recent price patterns.',
  };
}

export { formatApiError };
