/**
 * @fileoverview Bollinger Bands calculation.
 * Provides Bollinger Bands indicator calculation with bandwidth and position.
 */

import type { Bar } from "../../types";
import { round2 } from "./utils";

export interface BollingerResult {
  upper: number;
  middle: number;
  lower: number;
  bandwidth: number;
  position: number;
}

export function calculateBollingerBands(
  bars: Bar[],
  period: number = 20,
  stdDev: number = 2
): BollingerResult | null {
  if (bars.length < period) return null;

  const slice = bars.slice(-period);
  const sum = slice.reduce((acc, bar) => acc + bar.c, 0);
  const middle = sum / period;

  const squaredDiffs = slice.map(bar => Math.pow(bar.c - middle, 2));
  const avgSquaredDiff = squaredDiffs.reduce((a, b) => a + b, 0) / period;
  const standardDeviation = Math.sqrt(avgSquaredDiff);

  const upper = middle + stdDev * standardDeviation;
  const lower = middle - stdDev * standardDeviation;

  if (upper === lower) return null;

  const bandwidth = ((upper - lower) / middle) * 100;

  const currentPrice = bars[bars.length - 1]?.c;
  if (currentPrice === undefined) return null;
  const position = (currentPrice - lower) / (upper - lower);

  return {
    upper: round2(upper),
    middle: round2(middle),
    lower: round2(lower),
    bandwidth: round2(bandwidth),
    position: round2(Math.max(0, Math.min(1, position))),
  };
}
