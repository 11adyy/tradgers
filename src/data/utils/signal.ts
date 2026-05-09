/**
 * @fileoverview Trading signal calculation utilities.
 * Provides trading signal interpretation from technical metrics.
 * Combines multiple indicators into overall buy/sell/hold signals.
 */

import {
  SIGNAL_THRESHOLDS,
  MOMENTUM_THRESHOLDS,
} from "../config/technical-analysis";

export type SignalType = "bullish" | "bearish" | "neutral";
export type MomentumSignal =
  | "strong_bullish"
  | "bullish"
  | "neutral"
  | "bearish"
  | "strong_bearish";
export type StrengthLevel = "strong" | "moderate" | "weak";

export function classifyByThresholds<T>(
  value: number,
  thresholds: Array<[number, T]>,
  defaultValue: T
): T {
  const sorted = [...thresholds].sort((a, b) => b[0] - a[0]);
  for (const [threshold, label] of sorted) {
    if (value >= threshold) return label;
  }
  return defaultValue;
}

export function getOverallSignal(score: number): SignalType {
  if (score >= SIGNAL_THRESHOLDS.BULLISH) return "bullish";
  if (score <= SIGNAL_THRESHOLDS.BEARISH) return "bearish";
  return "neutral";
}

export function getMomentumSignal(score: number): MomentumSignal {
  if (score >= MOMENTUM_THRESHOLDS.STRONG_BULLISH) return "strong_bullish";
  if (score >= MOMENTUM_THRESHOLDS.BULLISH) return "bullish";
  if (score >= MOMENTUM_THRESHOLDS.NEUTRAL) return "neutral";
  if (score >= MOMENTUM_THRESHOLDS.BEARISH) return "bearish";
  return "strong_bearish";
}

export function getSignalStrength(score: number): "strong" | "moderate" {
  if (
    score >= SIGNAL_THRESHOLDS.STRONG ||
    score <= SIGNAL_THRESHOLDS.STRONG_BEARISH
  ) {
    return "strong";
  }
  return "moderate";
}

export function classifyStrengthByTouches(touches: number): StrengthLevel {
  if (touches >= 3) return "strong";
  if (touches >= 2) return "moderate";
  return "weak";
}
