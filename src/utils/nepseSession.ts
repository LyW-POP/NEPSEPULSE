import type { MarketPhase, MarketSessionStatus } from '../types/market.ts';

const NPT_OFFSET_MINUTES = 5 * 60 + 45; // UTC+05:45

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/**
 * Computes NEPSE market session state in Nepal Standard Time (NPT, UTC+05:45).
 * NEPSE operates Monday–Friday:
 *   - Pre-Open Session: 10:30 AM – 10:45 AM NPT
 *   - Continuous Trading: 11:00 AM – 3:00 PM NPT
 *   - Weekend Closure: Saturday & Sunday
 */
export function getNepseSessionStatus(now: Date = new Date()): MarketSessionStatus {
  const utcMs = now.getTime();
  const nptDate = new Date(utcMs + NPT_OFFSET_MINUTES * 60_000);

  const dayOfWeek = nptDate.getUTCDay(); // 0=Sun, 1=Mon ... 6=Sat
  const hours = nptDate.getUTCHours();
  const minutes = nptDate.getUTCMinutes();
  const seconds = nptDate.getUTCSeconds();
  const totalMinutes = hours * 60 + minutes;

  const ampm = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  const nptFormatted = `${pad2(hour12)}:${pad2(minutes)}:${pad2(seconds)} ${ampm} NPT`;
  const nptDateFormatted = `${SHORT_MONTHS[nptDate.getUTCMonth()]} ${nptDate.getUTCDate()}, ${nptDate.getUTCFullYear()}`;
  const nptDayOfWeek = DAY_NAMES[dayOfWeek];

  const isTradingDay = dayOfWeek >= 1 && dayOfWeek <= 5;

  let phase: MarketPhase = 'closed';
  let label = 'Market Closed';
  let nextEventLabel = '';
  let isTradingWindow = false;

  if (!isTradingDay) {
    phase = 'weekend';
    label = 'Weekend Closed';
    const daysUntilMonday = dayOfWeek === 6 ? 2 : 1;
    nextEventLabel = `Next pre-open: Monday 10:30 AM NPT (in ${daysUntilMonday} day${daysUntilMonday > 1 ? 's' : ''})`;
  } else if (totalMinutes >= 10 * 60 + 30 && totalMinutes < 10 * 60 + 45) {
    phase = 'pre-open';
    label = 'Pre-Open Session';
    const minsLeft = 10 * 60 + 45 - totalMinutes;
    nextEventLabel = `Pre-open ends in ${minsLeft} min · Continuous opens 11:00 AM NPT`;
    isTradingWindow = true;
  } else if (totalMinutes >= 10 * 60 + 45 && totalMinutes < 11 * 60) {
    phase = 'pre-open';
    label = 'Opening Match';
    const minsLeft = 11 * 60 - totalMinutes;
    nextEventLabel = `Continuous trading begins in ${minsLeft} min (11:00 AM NPT)`;
    isTradingWindow = true;
  } else if (totalMinutes >= 11 * 60 && totalMinutes < 15 * 60) {
    phase = 'live';
    label = 'Live Continuous Trading';
    const minsLeft = 15 * 60 - totalMinutes;
    const hrs = Math.floor(minsLeft / 60);
    const rem = minsLeft % 60;
    const leftText = hrs > 0 ? `${hrs}h ${rem}m` : `${rem}m`;
    nextEventLabel = `Closes at 3:00 PM NPT (${leftText} remaining)`;
    isTradingWindow = true;
  } else if (totalMinutes < 10 * 60 + 30) {
    phase = 'closed';
    label = 'Before Open';
    const minsUntil = 10 * 60 + 30 - totalMinutes;
    const hrs = Math.floor(minsUntil / 60);
    const rem = minsUntil % 60;
    const untilText = hrs > 0 ? `${hrs}h ${rem}m` : `${rem}m`;
    nextEventLabel = `Pre-open starts at 10:30 AM NPT (in ${untilText})`;
  } else {
    phase = 'closed';
    label = 'After Hours';
    if (dayOfWeek === 5) {
      nextEventLabel = 'Next pre-open: Monday 10:30 AM NPT';
    } else {
      const nextDay = DAY_NAMES[dayOfWeek + 1];
      nextEventLabel = `Next pre-open: ${nextDay} 10:30 AM NPT`;
    }
  }

  return {
    phase,
    label,
    nptFormatted,
    nptDateFormatted,
    nptDayOfWeek,
    nextEventLabel,
    isTradingWindow,
  };
}

export function getPhaseBadgeText(phase: MarketPhase): string {
  switch (phase) {
    case 'live':
      return 'Live Session';
    case 'pre-open':
      return 'Pre-Open';
    case 'weekend':
      return 'Weekend Close';
    default:
      return 'After Hours';
  }
}
