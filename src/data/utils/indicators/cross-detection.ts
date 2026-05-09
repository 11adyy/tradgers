/**
 * @fileoverview Cross detection algorithms for technical analysis.
 * Provides golden/death cross detection for moving averages.
 */

import type { Bar } from "../../types";

const SMA_50_PERIOD = 50;
const SMA_200_PERIOD = 200;
const CROSS_DETECTION_BUFFER = 5;
const MIN_BARS_FOR_CROSS_DETECTION = SMA_200_PERIOD + CROSS_DETECTION_BUFFER;

export interface CrossDetectionResult {
  goldenCross: boolean;
  lookbackDays: number;
}

export function detectGoldenDeathCross(bars: Bar[]): CrossDetectionResult {
  if (bars.length < MIN_BARS_FOR_CROSS_DETECTION) {
    return { goldenCross: false, lookbackDays: 0 };
  }

  const sma50History: number[] = [];
  const sma200History: number[] = [];

  let sum50 = 0;
  let sum200 = 0;

  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i];
    if (!bar) continue;
    sum50 += bar.c;
    sum200 += bar.c;

    if (i >= SMA_50_PERIOD) {
      const oldBar = bars[i - SMA_50_PERIOD];
      if (oldBar) sum50 -= oldBar.c;
    }

    if (i >= SMA_200_PERIOD) {
      const oldBar = bars[i - SMA_200_PERIOD];
      if (oldBar) sum200 -= oldBar.c;
    }

    if (i >= SMA_50_PERIOD - 1) {
      sma50History.push(sum50 / SMA_50_PERIOD);
    }
    if (i >= SMA_200_PERIOD - 1) {
      sma200History.push(sum200 / SMA_200_PERIOD);
    }
  }

  if (sma200History.length === 0) {
    return { goldenCross: false, lookbackDays: 0 };
  }

  const currentSma50 = sma50History[sma50History.length - 1];
  const currentSma200 = sma200History[sma200History.length - 1];
  if (currentSma50 === undefined || currentSma200 === undefined) {
    return { goldenCross: false, lookbackDays: 0 };
  }
  const isGoldenCross = currentSma50 > currentSma200;

  const maxLookback = Math.min(50, sma200History.length - 1);

  for (let i = 1; i <= maxLookback; i++) {
    const sma200Idx = sma200History.length - 1 - i;
    const sma50Idx = sma50History.length - 1 - i;

    if (sma200Idx < 0 || sma50Idx < 0) break;

    const prevSma50 = sma50History[sma50Idx];
    const prevSma200 = sma200History[sma200Idx];
    if (prevSma50 === undefined || prevSma200 === undefined) break;
    const wasGoldenCross = prevSma50 > prevSma200;

    if (wasGoldenCross !== isGoldenCross) {
      return { goldenCross: isGoldenCross, lookbackDays: i };
    }
  }

  return { goldenCross: isGoldenCross, lookbackDays: 0 };
}
