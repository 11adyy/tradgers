/**
 * @fileoverview Volatility calculation utilities.
 * Provides volatility calculations based on historical price data.
 * Includes standard deviation-based volatility metrics.
 */

import type { Bar } from "../types";

export function calculateVolatility(bars: Bar[]): number | null {
  if (bars.length < 2) return null;

  const returns: number[] = [];
  for (let i = 1; i < bars.length; i++) {
    const prevBar = bars[i - 1];
    const currBar = bars[i];
    if (!prevBar || !currBar) continue;
    const prevClose = prevBar.c;
    const currClose = currBar.c;
    if (prevClose > 0 && currClose > 0) {
      returns.push(Math.log(currClose / prevClose));
    }
  }

  if (returns.length < 2) return null;

  const mean = returns.reduce((sum, r) => sum + r, 0) / returns.length;

  const variance =
    returns.reduce((sum, r) => sum + Math.pow(r - mean, 2), 0) /
    (returns.length - 1);

  const dailyVol = Math.sqrt(variance);
  const annualizedVol = dailyVol * Math.sqrt(252);

  return annualizedVol * 100;
}
