/**
 * @fileoverview Relative Strength Index (RSI) calculation.
 * Provides RSI indicator calculation for technical analysis.
 */

import type { Bar } from "../../types";
import { round2 } from "./utils";

export function calculateRSI(bars: Bar[], period: number = 14): number | null {
  if (bars.length < period + 1) return null;

  let avgGain = 0;
  let avgLoss = 0;

  for (let i = 1; i <= period; i++) {
    const currBar = bars[i];
    const prevBar = bars[i - 1];
    if (!currBar || !prevBar) continue;
    const change = currBar.c - prevBar.c;
    if (change >= 0) {
      avgGain += change;
    } else {
      avgLoss += Math.abs(change);
    }
  }

  avgGain = avgGain / period;
  avgLoss = avgLoss / period;

  for (let i = period + 1; i < bars.length; i++) {
    const currBar = bars[i];
    const prevBar = bars[i - 1];
    if (!currBar || !prevBar) continue;
    const change = currBar.c - prevBar.c;
    const currentGain = change >= 0 ? change : 0;
    const currentLoss = change < 0 ? Math.abs(change) : 0;

    avgGain = (avgGain * (period - 1) + currentGain) / period;
    avgLoss = (avgLoss * (period - 1) + currentLoss) / period;
  }

  if (avgLoss === 0) return 100;

  const rs = avgGain / avgLoss;
  const rsi = 100 - 100 / (1 + rs);

  return round2(rsi);
}
