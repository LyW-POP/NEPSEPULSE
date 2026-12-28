import dotenv from 'dotenv';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  explainCompanyForecastSimply,
  fetchCompanyAnalysis,
  fetchLiveMarketSnapshot,
  formatApiError,
} from './server/geminiMarket.ts';
import type { CompanyAnalysis, MarketSnapshot } from './src/types/market.ts';
import { getNepseSessionStatus } from './src/utils/nepseSession.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Server-side in-memory TTL cache to reduce redundant search calls and keep refreshes snappy
let marketCache: { snapshot: MarketSnapshot; cachedAtMs: number } | null = null;
let inFlightMarket: Promise<MarketSnapshot> | null = null;

const companyCache = new Map<string, { analysis: CompanyAnalysis; cachedAtMs: number }>();
const inFlightCompanies = new Map<string, Promise<CompanyAnalysis>>();

function getMarketCacheTtlMs(): number {
  const session = getNepseSessionStatus();
  return session.isTradingWindow ? 5 * 60_000 : 45 * 60_000;
}

function getCompanyCacheTtlMs(): number {
  const session = getNepseSessionStatus();
  return session.isTradingWindow ? 4 * 60_000 : 60 * 60_000;
}

function withCacheMeta(snapshot: MarketSnapshot, cachedAtMs: number, forceCachedStatus: boolean): MarketSnapshot {
  const ageMin = Math.max(0, Math.round((Date.now() - cachedAtMs) / 60_000));
  return {
    ...snapshot,
    sourceStatus: forceCachedStatus ? 'cached' : snapshot.sourceStatus,
    cacheAgeMinutes: ageMin,
  };
}

async function resolveMarketSnapshot(forceRefresh: boolean): Promise<MarketSnapshot> {
  const ttl = getMarketCacheTtlMs();
  if (!forceRefresh && marketCache && Date.now() - marketCache.cachedAtMs < ttl) {
    return withCacheMeta(marketCache.snapshot, marketCache.cachedAtMs, true);
  }

  if (inFlightMarket) {
    return inFlightMarket;
  }

  const task = fetchLiveMarketSnapshot()
    .then((snapshot) => {
      marketCache = { snapshot, cachedAtMs: Date.now() };
      return withCacheMeta(snapshot, marketCache.cachedAtMs, false);
    })
    .finally(() => {
      inFlightMarket = null;
    });

  inFlightMarket = task;
  return task;
}

async function resolveCompanyAnalysis(symbol: string, forceRefresh: boolean): Promise<CompanyAnalysis> {
  const clean = symbol.trim().toUpperCase();
  const ttl = getCompanyCacheTtlMs();
  const existing = companyCache.get(clean);

  if (!forceRefresh && existing && Date.now() - existing.cachedAtMs < ttl) {
    return {
      ...existing.analysis,
      sourceStatus: 'cached',
    };
  }

  const pending = inFlightCompanies.get(clean);
  if (pending) {
    return pending;
  }

  const task = fetchCompanyAnalysis(clean)
    .then((analysis) => {
      companyCache.set(clean, { analysis, cachedAtMs: Date.now() });
      return analysis;
    })
    .finally(() => {
      inFlightCompanies.delete(clean);
    });

  inFlightCompanies.set(clean, task);
  return task;
}

function isValidSymbol(symbol: string): boolean {
  return /^[A-Z0-9]{2,14}$/.test(symbol);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/market/status', (_req, res) => {
    res.json(getNepseSessionStatus());
  });

  // Returns filenames inside public/logos/ so the client avoids 404 probes for missing icons
  app.get('/api/logos/available', (_req, res) => {
    try {
      const logosDir = path.resolve(__dirname, 'public', 'logos');
      if (!fs.existsSync(logosDir)) {
        res.json({ files: [] });
        return;
      }
      const files = fs
        .readdirSync(logosDir)
        .filter((name) => /^[A-Za-z0-9_-]+\.(svg|png|webp|jpg|jpeg)$/i.test(name));
      res.json({ files });
    } catch {
      res.json({ files: [] });
    }
  });

  // Allowlisted proxy for the user's local NEPSE API so `tsx server.ts` avoids CORS too
  app.get('/nepse-api/api/v1/market/today-price', async (_req, res) => {
    const baseUrl = (process.env.NEPSE_LOCAL_API_URL || 'http://localhost:8080').replace(/\/+$/, '');
    const targetUrl = `${baseUrl}/api/v1/market/today-price`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const upstream = await fetch(targetUrl, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!upstream.ok) {
        res.status(200).json({
          status: 'error',
          message: `Local API responded with HTTP ${upstream.status}.`,
          data: [],
        });
        return;
      }
      const data = await upstream.json();
      res.status(200).json(data);
    } catch {
      res.status(200).json({
        status: 'unreachable',
        message: 'Local NEPSE API at http://localhost:8080 is not reachable.',
        data: [],
      });
    } finally {
      clearTimeout(timer);
    }
  });

  app.get('/api/market/snapshot', async (_req, res) => {
    try {
      const snapshot = await resolveMarketSnapshot(false);
      res.json({ session: getNepseSessionStatus(), snapshot });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        code: formatted.code,
        retryable: formatted.retryable,
        cachedSnapshot: marketCache ? withCacheMeta(marketCache.snapshot, marketCache.cachedAtMs, true) : null,
      });
    }
  });

  app.post('/api/market/refresh', async (_req, res) => {
    try {
      const snapshot = await resolveMarketSnapshot(true);
      res.json({ session: getNepseSessionStatus(), snapshot });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        code: formatted.code,
        retryable: formatted.retryable,
        cachedSnapshot: marketCache ? withCacheMeta(marketCache.snapshot, marketCache.cachedAtMs, true) : null,
      });
    }
  });

  app.get('/api/company/:symbol', async (req, res) => {
    const symbol = String(req.params.symbol ?? '').trim().toUpperCase();
    if (!isValidSymbol(symbol)) {
      res.status(400).json({ error: 'Enter a valid NEPSE ticker symbol (2–14 letters/digits, e.g., NABIL).' });
      return;
    }
    try {
      const analysis = await resolveCompanyAnalysis(symbol, false);
      res.json({ session: getNepseSessionStatus(), analysis });
    } catch (err) {
      const formatted = formatApiError(err);
      const cached = companyCache.get(symbol);
      res.status(formatted.status).json({
        error: formatted.message,
        code: formatted.code,
        retryable: formatted.retryable,
        cachedAnalysis: cached ? { ...cached.analysis, sourceStatus: 'cached' } : null,
      });
    }
  });

  app.post('/api/company/analyze', async (req, res) => {
    const symbol = String(req.body?.symbol ?? '').trim().toUpperCase();
    const force = Boolean(req.body?.force);
    if (!isValidSymbol(symbol)) {
      res.status(400).json({ error: 'Enter a valid NEPSE ticker symbol (2–14 letters/digits, e.g., NABIL).' });
      return;
    }
    try {
      const analysis = await resolveCompanyAnalysis(symbol, force);
      res.json({ session: getNepseSessionStatus(), analysis });
    } catch (err) {
      const formatted = formatApiError(err);
      const cached = companyCache.get(symbol);
      res.status(formatted.status).json({
        error: formatted.message,
        code: formatted.code,
        retryable: formatted.retryable,
        cachedAnalysis: cached ? { ...cached.analysis, sourceStatus: 'cached' } : null,
      });
    }
  });

  // On-demand Gemini plain-English explanation (only triggered when user clicks button)
  app.post('/api/company/explain', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const symbol = String(body.symbol ?? '').trim().toUpperCase();
    if (!isValidSymbol(symbol)) {
      res.status(400).json({ error: 'Invalid NEPSE ticker symbol.' });
      return;
    }

    const toFinite = (v: unknown) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : 0;
    };
    const ltp = toFinite(body.ltp);
    if (ltp <= 0) {
      res.status(400).json({ error: 'A valid positive stock price is required.' });
      return;
    }

    try {
      const result = await explainCompanyForecastSimply({
        symbol,
        companyName: String(body.companyName ?? symbol).slice(0, 120),
        sector: String(body.sector ?? 'NEPSE Listed').slice(0, 60),
        ltp,
        changePct: toFinite(body.changePct),
        nextHorizonLabel: String(body.nextHorizonLabel ?? "Tomorrow's Session").slice(0, 40),
        nextGuessLabel: String(body.nextGuessLabel ?? 'Flat / Sideways').slice(0, 40),
        nextMid: toFinite(body.nextMid),
        nextHigh: toFinite(body.nextHigh),
        nextHighPct: toFinite(body.nextHighPct),
        nextLow: toFinite(body.nextLow),
        nextLowPct: toFinite(body.nextLowPct),
        fiveDayGuessLabel: String(body.fiveDayGuessLabel ?? 'Flat / Sideways').slice(0, 40),
        fiveDayMid: toFinite(body.fiveDayMid),
        fiveDayHigh: toFinite(body.fiveDayHigh),
        fiveDayHighPct: toFinite(body.fiveDayHighPct),
        fiveDayLow: toFinite(body.fiveDayLow),
        fiveDayLowPct: toFinite(body.fiveDayLowPct),
      });
      res.json(result);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        code: formatted.code,
        retryable: formatted.retryable,
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NEPSE Pulse server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
