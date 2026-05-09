/**
 * @fileoverview MACD (Moving Average Convergence Divergence) calculation.
 * Provides MACD indicator calculation with signal line and histogram.
 */

import type { Bar } from "../../types";
import { round4 } from "./utils";

export interface MacdResult {
  macdLine: number;
  signalLine: number;
  histogram: number;
  histogramHistory: number[];
}

export function calculateMACD(
  bars: Bar[],
  fastPeriod: number = 12,
  slowPeriod: number = 26,
  signalPeriod: number = 9
): MacdResult | null {
  if (bars.length < slowPeriod + signalPeriod) return null;

  const emaFastValues: number[] = [];
  const emaSlowValues: number[] = [];

  let emaFastSum = 0;
  for (let i = 0; i < fastPeriod; i++) {
    const bar = bars[i];
    if (!bar) continue;
    emaFastSum += bar.c;
  }
  let emaFast = emaFastSum / fastPeriod;

  let emaSlowSum = 0;
  for (let i = 0; i < slowPeriod; i++) {
    const bar = bars[i];
    if (!bar) continue;
    emaSlowSum += bar.c;
  }
  let emaSlow = emaSlowSum / slowPeriod;

  const fastMultiplier = 2 / (fastPeriod + 1);
  const slowMultiplier = 2 / (slowPeriod + 1);

  for (let i = fastPeriod; i < slowPeriod; i++) {
    const bar = bars[i];
    if (!bar) continue;
    emaFast = (bar.c - emaFast) * fastMultiplier + emaFast;
  }

  for (let i = slowPeriod; i < bars.length; i++) {
    const bar = bars[i];
    if (!bar) continue;
    emaFast = (bar.c - emaFast) * fastMultiplier + emaFast;
    emaSlow = (bar.c - emaSlow) * slowMultiplier + emaSlow;
    emaFastValues.push(emaFast);
    emaSlowValues.push(emaSlow);
  }

  const macdValues: number[] = [];
  for (let i = 0; i < emaFastValues.length; i++) {
    const fastVal = emaFastValues[i];
    const slowVal = emaSlowValues[i];
    if (fastVal === undefined || slowVal === undefined) continue;
    macdValues.push(fastVal - slowVal);
  }

  if (macdValues.length < signalPeriod) return null;

  let signalSum = 0;
  for (let i = 0; i < signalPeriod; i++) {
    const macdVal = macdValues[i];
    if (macdVal === undefined) continue;
    signalSum += macdVal;
  }
  let signalLine = signalSum / signalPeriod;

  const signalMultiplier = 2 / (signalPeriod + 1);
  const histogramHistory: number[] = [];

  for (let i = 0; i < signalPeriod; i++) {
    const macdVal = macdValues[i];
    if (macdVal === undefined) continue;
    histogramHistory.push(macdVal - signalLine);
  }

  for (let i = signalPeriod; i < macdValues.length; i++) {
    const macdVal = macdValues[i];
    if (macdVal === undefined) continue;
    signalLine = (macdVal - signalLine) * signalMultiplier + signalLine;
    histogramHistory.push(macdVal - signalLine);
  }

  const macdLine = macdValues[macdValues.length - 1];
  const histogram = histogramHistory[histogramHistory.length - 1];

  if (macdLine === undefined || histogram === undefined) return null;

  return {
    macdLine: round4(macdLine),
    signalLine: round4(signalLine),
    histogram: round4(histogram),
    histogramHistory: histogramHistory.map(round4),
  };
}

export function detectMacdCrossover(
  histogramHistory: number[]
): "bullish_crossover" | "bearish_crossover" | "neutral" {
  if (histogramHistory.length < 2) return "neutral";

  const recent = histogramHistory.slice(-3);

  for (let i = 1; i < recent.length; i++) {
    const prev = recent[i - 1];
    const curr = recent[i];

    if (prev === undefined || curr === undefined) continue;

    if (prev < 0 && curr >= 0) {
      return "bullish_crossover";
    }
    if (prev > 0 && curr <= 0) {
      return "bearish_crossover";
    }
  }

  return "neutral";
}
