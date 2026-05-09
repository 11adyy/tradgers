/**
 * @fileoverview Price calculation utilities.
 * Provides price analysis including returns, volume metrics, and bar sorting.
 * Defines constants for lookback periods and data limits.
 */

import type { Bar, PriceReturns, VolumeData } from "../types";

export const DAY_MS = 24 * 60 * 60 * 1000;
export const LOOKBACK_MONTHS = 13;
export const BARS_LIMIT = 400;
export const COMMODITY_LOOKBACK_DAYS = 35;

export const LOOKBACK_1D = 1;
export const LOOKBACK_1W = 7;
export const LOOKBACK_1M = 30;
export const LOOKBACK_3M = 90;
export const SLACK_1D = 3;
export const SLACK_1W = 3;
export const SLACK_1M = 10;
export const SLACK_3M = 7;

export function round2(value: number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  if (!Number.isFinite(value)) return null;
  return Math.round(value * 100) / 100;
}

export function percentageChange(
  label: string,
  current: number | null,
  past: number | null,
  warnList: string[]
): number | null {
  if (current === null || past === null) {
    warnList.push(`${label} return unavailable (missing data)`);
    return null;
  }
  if (!Number.isFinite(current) || !Number.isFinite(past) || past === 0) {
    warnList.push(`${label} return unavailable (invalid data)`);
    return null;
  }
  return ((current - past) / past) * 100;
}

export function closestPriorClose(
  bars: Bar[],
  daysAgo: number,
  maxSlackDays: number,
  anchorTs: number,
  label?: string,
  warnList?: string[]
): { close: number | null; warning?: string } {
  if (!bars || bars.length === 0) {
    const msg = label
      ? `${label} return unavailable (no bars)`
      : "No bars available";
    if (warnList) warnList.push(msg);
    return { close: null, warning: warnList ? undefined : msg };
  }

  const target = anchorTs - daysAgo * DAY_MS;
  let bestPast: Bar | null = null;
  let bestPastDiff = Infinity;

  for (const bar of bars) {
    const time = new Date(bar.t).getTime();
    const diff = target - time;
    if (diff >= 0 && diff < bestPastDiff) {
      bestPast = bar;
      bestPastDiff = diff;
    }
  }

  if (!bestPast) {
    const msg = label
      ? `${label} return unavailable (no bar on/before target)`
      : "No bar on/before target";
    if (warnList) warnList.push(msg);
    return { close: null, warning: warnList ? undefined : msg };
  }

  const diffDays = bestPastDiff / DAY_MS;
  if (diffDays > maxSlackDays) {
    const msg = label
      ? `${label} return unavailable (no bar within ${maxSlackDays}d of target)`
      : `No bar within ${maxSlackDays}d of target`;
    if (warnList) warnList.push(msg);
    return { close: null, warning: warnList ? undefined : msg };
  }

  return { close: typeof bestPast?.c === "number" ? bestPast.c : null };
}

export function findFirstBarOfYear(bars: Bar[], year: number): number | null {
  const bar = bars.find(b => new Date(b.t).getFullYear() === year);
  return bar?.c ?? null;
}

export function sortBarsAsc(bars: Bar[]): Bar[] {
  return bars
    .slice()
    .sort((a, b) => new Date(a.t).getTime() - new Date(b.t).getTime());
}

export function calculateVolumeMetrics(bars: Bar[]): VolumeData {
  const recentBars = bars.slice(-20);
  const avgVolume =
    recentBars.length > 0
      ? recentBars.reduce((sum, bar) => sum + (bar.v || 0), 0) /
        recentBars.length
      : 0;
  const latestVolume = bars[bars.length - 1]?.v ?? 0;
  return {
    volume: Math.round(latestVolume),
    avg_volume_20d: Math.round(avgVolume),
  };
}

export function calculateReturns(
  bars: Bar[],
  anchorTs: number,
  symbol: string,
  warnings: string[],
  options: { include1d?: boolean; include3m?: boolean } = {}
): PriceReturns & { currentClose: number | null } {
  const lastBar = bars[bars.length - 1];
  const currentClose = lastBar !== undefined ? lastBar.c : null;
  const currentYear = new Date(anchorTs).getFullYear();

  const lb1D = options.include1d
    ? closestPriorClose(bars, LOOKBACK_1D, SLACK_1D, anchorTs)
    : { close: null };
  const lb1W = closestPriorClose(bars, LOOKBACK_1W, SLACK_1W, anchorTs);
  const lb1M = closestPriorClose(bars, LOOKBACK_1M, SLACK_1M, anchorTs);
  const lb3M = options.include3m
    ? closestPriorClose(bars, LOOKBACK_3M, SLACK_3M, anchorTs)
    : { close: null };
  const priceYTD = findFirstBarOfYear(bars, currentYear);

  if (priceYTD === null) {
    warnings.push(
      `${symbol} YTD price unavailable; ytd change may be missing.`
    );
  }

  const result: PriceReturns & { currentClose: number | null } = {
    currentClose,
    change_1w:
      currentClose === null || lb1W.close === null
        ? null
        : currentClose - lb1W.close,
    change_1w_pct: percentageChange(
      `${symbol} 1w`,
      currentClose,
      lb1W.close,
      warnings
    ),
    change_1m:
      currentClose === null || lb1M.close === null
        ? null
        : currentClose - lb1M.close,
    change_1m_pct: percentageChange(
      `${symbol} 1m`,
      currentClose,
      lb1M.close,
      warnings
    ),
    change_ytd:
      currentClose === null || priceYTD === null
        ? null
        : currentClose - priceYTD,
    change_ytd_pct: percentageChange(
      `${symbol} ytd`,
      currentClose,
      priceYTD,
      warnings
    ),
  };

  if (options.include1d) {
    result.change_1d =
      currentClose === null || lb1D.close === null
        ? null
        : currentClose - lb1D.close;
    result.change_1d_pct = percentageChange(
      `${symbol} 1d`,
      currentClose,
      lb1D.close,
      warnings
    );
  }

  if (options.include3m) {
    result.change_3m =
      currentClose === null || lb3M.close === null
        ? null
        : currentClose - lb3M.close;
    result.change_3m_pct = percentageChange(
      `${symbol} 3m`,
      currentClose,
      lb3M.close,
      warnings
    );
  }

  return result;
}
