import type { CompanyAnalysis, MarketSnapshot } from '../types/market.ts';
import { fmtNumber, fmtPct } from './format.ts';

export interface MarketPlainSummary {
  overallMood: string;
  moodTone: 'up' | 'down' | 'flat';
  expectHeading: string;
  whatToExpect: string;
  simpleTakeaway: string;
}

export function buildMarketPlainSummary(
  snapshot: MarketSnapshot,
  isTradingWindow: boolean,
): MarketPlainSummary {
  const { nepse, advancers, decliners } = snapshot.indexData;
  const f = snapshot.dailyForecast;

  let moodTone: 'up' | 'down' | 'flat' = 'flat';
  let overallMood = 'Calm and steady — buyers and sellers are roughly balanced.';

  const moreBuyers =
    advancers !== undefined && decliners !== undefined ? advancers > decliners + 10 : nepse.changePct > 0.2;
  const moreSellers =
    advancers !== undefined && decliners !== undefined ? decliners > advancers + 10 : nepse.changePct < -0.2;

  if (nepse.changePct >= 1.2) {
    moodTone = 'up';
    overallMood = 'Strong energy today — buyers pushed most prices noticeably higher.';
  } else if (nepse.changePct > 0.1 || moreBuyers) {
    moodTone = 'up';
    overallMood = 'Slightly positive today — more buyers than sellers.';
  } else if (nepse.changePct <= -1.2) {
    moodTone = 'down';
    overallMood = 'Cautious and lower today — sellers stayed in control across most sectors.';
  } else if (nepse.changePct < -0.1 || moreSellers) {
    moodTone = 'down';
    overallMood = 'Slightly softer today — a bit more selling than buying.';
  }

  const lowPct = f.expectedChangeLowPct;
  const highPct = f.expectedChangeHighPct;
  const swingWidth = Math.abs(highPct - lowPct);

  const pace =
    swingWidth <= 1.8
      ? 'mild swings'
      : swingWidth <= 3.2
        ? 'moderate swings'
        : 'wider, fast swings';
  const moveVerb = swingWidth <= 1.8 ? 'move slowly' : swingWidth <= 3.2 ? 'shift gradually' : 'swing actively';

  const expectHeading = isTradingWindow ? 'What to Expect Later Today' : 'What to Expect Tomorrow';
  const whatToExpect = `Likely to ${moveVerb} between ${fmtPct(highPct)} and ${fmtPct(lowPct)} (${pace}).`;

  let simpleTakeaway =
    'Prices are moving within a normal range, so take your time instead of chasing quick jumps.';
  if (f.direction === 'Up' && swingWidth <= 2.2) {
    simpleTakeaway =
      'The market feels gently upbeat—good for checking strong, steady companies rather than rushing.';
  } else if (f.direction === 'Down') {
    simpleTakeaway =
      'Short-term prices may wobble lower—patience helps when sellers are taking profits.';
  } else if (swingWidth > 3.2) {
    simpleTakeaway =
      'Swings could feel choppy, so avoid putting all your money into a single sudden move.';
  }

  return {
    overallMood,
    moodTone,
    expectHeading,
    whatToExpect,
    simpleTakeaway,
  };
}

export interface SimpleVerdict {
  label: 'Strong Push Up' | 'Steady Climb' | 'Cooling Down' | 'Choppy / Risky' | 'Calm & Steady';
  classes: string;
  caption: string;
}

export function computeSimpleVerdict(analysis: CompanyAnalysis): SimpleVerdict {
  const f = analysis.forecastToday;
  const dayPct = analysis.quote.changePct;
  const swingPct = f.technicalMetrics?.volatilityPct ?? Math.abs(f.expectedChangeHighPct - f.expectedChangeLowPct) / 2;
  const aboveAvg = f.technicalMetrics
    ? analysis.quote.ltp >= f.technicalMetrics.smaLong
    : f.direction === 'Up';

  if (swingPct >= 3.0 || (Math.abs(dayPct) >= 3.5 && f.confidencePct < 58)) {
    return {
      label: 'Choppy / Risky',
      classes: 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/35',
      caption: 'Bigger ups and downs than usual—prices can jump quickly both ways.',
    };
  }

  if (f.direction === 'Up' && dayPct >= 1.5 && aboveAvg) {
    return {
      label: 'Strong Push Up',
      classes: 'bg-[#10B981]/15 text-[#34D399] border-[#10B981]/35',
      caption: 'Buyers are actively lifting the price above its recent average.',
    };
  }

  if (f.direction === 'Up' || (aboveAvg && dayPct >= 0)) {
    return {
      label: 'Steady Climb',
      classes: 'bg-[#10B981]/12 text-[#34D399] border-[#10B981]/30',
      caption: 'Price is holding up nicely with calm, steady buyer interest.',
    };
  }

  if (f.direction === 'Down' || dayPct <= -0.8) {
    return {
      label: 'Cooling Down',
      classes: 'bg-[#F43F5E]/15 text-[#FB7185] border-[#F43F5E]/35',
      caption: 'Taking a breather as some owners lock in earlier profits.',
    };
  }

  return {
    label: 'Calm & Steady',
    classes: 'bg-[#1D2942] text-[#CBD5E1] border-[#2E4163]',
    caption: 'Moving sideways inside a familiar, quiet price zone.',
  };
}

export interface CompanyPriceStory {
  happenedRecently: string;
  whyItMoved: string;
  whatNext: string;
}

export function buildCompanyPriceStory(
  analysis: CompanyAnalysis,
  isTradingWindow: boolean,
): CompanyPriceStory {
  const { quote, historicalSeries, swingEvents, forecastToday } = analysis;

  // 1. What happened recently
  let happenedRecently = '';
  if (historicalSeries.length >= 3) {
    const start = historicalSeries[Math.max(0, historicalSeries.length - 4)].close;
    const recentChangePct = start > 0 ? ((quote.ltp - start) / start) * 100 : quote.changePct;
    if (recentChangePct > 2) {
      happenedRecently = `Over the last few updates, ${analysis.symbol} climbed about ${recentChangePct.toFixed(1)}% to Rs. ${fmtNumber(quote.ltp)}.`;
    } else if (recentChangePct < -2) {
      happenedRecently = `Over the last few updates, ${analysis.symbol} slipped about ${Math.abs(recentChangePct).toFixed(1)}% to Rs. ${fmtNumber(quote.ltp)}.`;
    } else {
      happenedRecently = `Recently, ${analysis.symbol} stayed mostly steady near Rs. ${fmtNumber(quote.ltp)}, with only small day-to-day moves.`;
    }
  } else {
    happenedRecently = `${analysis.symbol} last traded at Rs. ${fmtNumber(quote.ltp)} (${fmtPct(quote.changePct)} on the latest session).`;
  }

  // 2. Why it moved
  const latestEvent = swingEvents[swingEvents.length - 1] ?? swingEvents[0];
  const whyItMoved = latestEvent?.context
    ? latestEvent.context
    : `${analysis.sector} trading activity and regular buyer-seller demand shaped the latest move.`;

  // 3. What might happen next in Rupees
  const timeframeWord = isTradingWindow ? 'Later today' : 'In the next session';
  const moodWord =
    forecastToday.direction === 'Up'
      ? 'gently higher'
      : forecastToday.direction === 'Down'
        ? 'slightly lower'
        : 'mostly sideways';
  const whatNext = `${timeframeWord}, it could trade around Rs. ${fmtNumber(forecastToday.expectedLow, 0)} to Rs. ${fmtNumber(forecastToday.expectedHigh, 0)} (${moodWord}).`;

  return {
    happenedRecently,
    whyItMoved,
    whatNext,
  };
}
