import type {
  CompanyAnalysis,
  ForecastBand,
  ForecastDirection,
  TechnicalMetrics,
} from '../types/market.ts';

function round2(n: number): number {
  return Number(n.toFixed(2));
}

function calcSma(values: number[], window: number): number {
  if (values.length === 0) return 0;
  const slice = values.slice(-Math.min(window, values.length));
  return slice.reduce((acc, v) => acc + v, 0) / slice.length;
}

/**
 * Computes RSI (adapted cleanly when fewer than 15 bars are available).
 */
function calcRsi(values: number[], period = 14): number {
  if (values.length < 3) return 50;
  const start = Math.max(1, values.length - period);
  let gains = 0;
  let losses = 0;
  let count = 0;
  for (let i = start; i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    if (diff > 0) gains += diff;
    else losses += Math.abs(diff);
    count++;
  }
  if (count === 0) return 50;
  const avgGain = gains / count;
  const avgLoss = losses / count;
  if (avgLoss === 0) return avgGain > 0 ? 78 : 50;
  const rs = avgGain / avgLoss;
  return round2(100 - 100 / (1 + rs));
}

/**
 * Computes standard deviation of percentage returns as a volatility proxy.
 */
function calcVolatilityPct(values: number[]): number {
  if (values.length < 3) return 1.8;
  const returns: number[] = [];
  for (let i = 1; i < values.length; i++) {
    const prev = values[i - 1];
    if (prev > 0) {
      returns.push(((values[i] - prev) / prev) * 100);
    }
  }
  if (returns.length < 2) return 1.8;
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((a, r) => a + (r - mean) ** 2, 0) / returns.length;
  const std = Math.sqrt(variance);
  // Clamp to sensible NEPSE daily swing range when series contains monthly checkpoints
  return round2(Math.max(0.7, Math.min(4.8, std * 0.45 + 0.65)));
}

export function computeTechnicalMetrics(closes: number[]): TechnicalMetrics {
  const smaShort = round2(calcSma(closes, 3));
  const smaLong = round2(calcSma(closes, 7));
  const rsi14 = calcRsi(closes, 10);
  const volatilityPct = calcVolatilityPct(closes);
  return { smaShort, smaLong, rsi14, volatilityPct };
}

/**
 * Computes a deterministic local technical forecast directly in JavaScript
 * using SMA crossover trend, RSI mean-reversion pressure, and volatility bands.
 */
export function computeLocalTechnicalForecast(
  closes: number[],
  currentPrice: number,
  options: {
    horizonDays: 1 | 5;
    horizonLabel: string;
    subjectLabel: string;
    isIndex?: boolean;
  },
): ForecastBand {
  const safePrice = currentPrice > 0 ? currentPrice : closes[closes.length - 1] || 100;
  const series = closes.length > 0 ? [...closes.slice(0, -1), safePrice] : [safePrice];
  const metrics = computeTechnicalMetrics(series);

  const smaGapPct = metrics.smaLong > 0 ? ((metrics.smaShort - metrics.smaLong) / metrics.smaLong) * 100 : 0;
  const lastReturnPct =
    series.length >= 2 && series[series.length - 2] > 0
      ? ((safePrice - series[series.length - 2]) / series[series.length - 2]) * 100
      : 0;

  // Trend score combines short-vs-long MA alignment, recent momentum, and RSI overbought/oversold drag
  let trendScore = smaGapPct * 0.35 + lastReturnPct * 0.18;
  if (metrics.rsi14 >= 68) {
    trendScore -= 0.45; // mild mean-reversion pullback bias
  } else if (metrics.rsi14 <= 34) {
    trendScore += 0.55; // oversold bounce bias
  }

  const horizonScale = options.horizonDays === 5 ? 1.85 : 1.0;
  const dailyBandPct = options.isIndex
    ? Math.max(0.55, Math.min(2.1, metrics.volatilityPct * 0.6))
    : Math.max(1.1, Math.min(4.6, metrics.volatilityPct * 1.1));

  const bandPct = dailyBandPct * horizonScale;
  const baseDriftPct = Math.max(
    -bandPct * 0.55,
    Math.min(bandPct * 0.55, trendScore * (options.horizonDays === 5 ? 0.95 : 0.48)),
  );

  const expectedBase = round2(safePrice * (1 + baseDriftPct / 100));
  const expectedLow = round2(safePrice * (1 + (baseDriftPct - bandPct) / 100));
  const expectedHigh = round2(safePrice * (1 + (baseDriftPct + bandPct) / 100));

  const pct = (v: number) => round2(((v - safePrice) / safePrice) * 100);

  let direction: ForecastDirection = 'Sideways';
  if (baseDriftPct >= (options.isIndex ? 0.18 : 0.35)) {
    direction = 'Up';
  } else if (baseDriftPct <= (options.isIndex ? -0.18 : -0.35)) {
    direction = 'Down';
  }

  // Higher confidence when trend aligns cleanly and volatility stays moderate
  const alignmentBonus =
    (metrics.smaShort >= metrics.smaLong && metrics.rsi14 >= 48 && metrics.rsi14 <= 66) ||
    (metrics.smaShort < metrics.smaLong && metrics.rsi14 <= 52 && metrics.rsi14 >= 34)
      ? 8
      : 0;
  const volPenalty = Math.round(metrics.volatilityPct * 3.5);
  const rawConfidence = 62 + alignmentBonus - volPenalty + (options.horizonDays === 5 ? -5 : 2);
  const confidencePct = Math.max(38, Math.min(76, Math.round(rawConfidence)));

  const maState =
    metrics.smaShort > metrics.smaLong
      ? 'price is sitting comfortably above its recent average'
      : metrics.smaShort < metrics.smaLong
        ? 'price is sitting slightly below its recent average'
        : 'price is right around its normal average';

  const rsiState =
    metrics.rsi14 >= 68
      ? 'buying looks a bit rushed, so a short pause is possible'
      : metrics.rsi14 <= 34
        ? 'selling looks overdone, which can invite bargain buyers'
        : 'buying and selling look fairly balanced';

  const catalysts: string[] = [];
  const risks: string[] = [];

  if (metrics.smaShort >= metrics.smaLong) {
    catalysts.push(`Staying above the recent average (${metrics.smaLong.toFixed(0)}) supports steady buyers.`);
  } else {
    risks.push(`Trading below the recent average (${metrics.smaLong.toFixed(0)}) can slow down rebounds.`);
  }

  if (metrics.rsi14 <= 42) {
    catalysts.push('Price has cooled off enough that bargain buyers may step back in.');
  } else if (metrics.rsi14 >= 66) {
    risks.push('Fast recent buying can tempt owners to take quick profits.');
  }

  catalysts.push(`Recent moves stay mostly within about ±${bandPct.toFixed(1)}% in a normal ${options.horizonDays === 5 ? 'week' : 'day'}.`);
  risks.push('Big news or sudden rush buying/selling can push prices outside this normal range.');

  return {
    horizonLabel: `${options.horizonLabel} · Local Estimate`,
    direction,
    expectedLow,
    expectedBase,
    expectedHigh,
    expectedChangeLowPct: pct(expectedLow),
    expectedChangeBasePct: pct(expectedBase),
    expectedChangeHighPct: pct(expectedHigh),
    confidencePct,
    summary: `Local Technical Estimate (Offline/Fallback): For ${options.subjectLabel}, ${maState} and ${rsiState}. Expect typical swings of about ±${bandPct.toFixed(1)}% around the latest close.`,
    catalysts: catalysts.slice(0, 3),
    risks: risks.slice(0, 3),
    methodLabel: 'Local Technical Estimate (Offline/Fallback)',
    technicalMetrics: metrics,
  };
}

/**
 * Rebuilds a full CompanyAnalysis with fresh local technical forecasts derived
 * from its existing price series when live AI hits quota/429.
 */
export function buildCompanyLocalFallback(base: CompanyAnalysis, isTradingWindow: boolean): CompanyAnalysis {
  const closes = base.historicalSeries.map((pt) => pt.close);
  const horizonToday = isTradingWindow ? "Today's Session Outlook" : 'Next Session Outlook';

  return {
    ...base,
    sourceStatus: 'local-fallback',
    forecastToday: computeLocalTechnicalForecast(closes, base.quote.ltp, {
      horizonDays: 1,
      horizonLabel: horizonToday,
      subjectLabel: base.symbol,
      isIndex: false,
    }),
    forecast5Day: computeLocalTechnicalForecast(closes, base.quote.ltp, {
      horizonDays: 5,
      horizonLabel: '5-Session Outlook',
      subjectLabel: base.symbol,
      isIndex: false,
    }),
  };
}
