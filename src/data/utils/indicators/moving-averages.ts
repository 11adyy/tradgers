/**
 * @fileoverview Moving average calculation utilities.
 * Provides Simple Moving Average (SMA) and Exponential Moving Average (EMA) calculations.
 */

import type { Bar } from "../../types";
import { round2 } from "./utils";

export function calculateSMA(bars: Bar[], period: number): number | null {
  if (bars.length < period) return null;
  const sum = bars.slice(-period).reduce((acc, bar) => acc + bar.c, 0);
  return round2(sum / period);
}

export function calculateEMA(bars: Bar[], period: number): number | null {
  if (bars.length < period) return null;

  const smaSum = bars.slice(0, period).reduce((acc, bar) => acc + bar.c, 0);
  let ema = smaSum / period;

  const multiplier = 2 / (period + 1);
  for (let i = period; i < bars.length; i++) {
    const bar = bars[i];
    if (!bar) continue;
    ema = (bar.c - ema) * multiplier + ema;
  }

  return round2(ema);
}
