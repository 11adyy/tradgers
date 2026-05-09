/**
 * @fileoverview Momentum-related types.
 * Defines types and Zod schemas for stock momentum data.
 * Includes timeframe returns and trend analysis types.
 */

import { z } from "zod";

const TimeframeReturnsSchema = z.object({
  "1D": z.number().nullable(),
  "5D": z.number().nullable(),
  "1M": z.number().nullable(),
  "3M": z.number().nullable(),
  "6M": z.number().nullable(),
  YTD: z.number().nullable(),
  "1Y": z.number().nullable(),
});

const RelativeStrengthSchema = z.object({
  "1D": z.number().nullable(),
  "5D": z.number().nullable(),
  "1M": z.number().nullable(),
  "3M": z.number().nullable(),
  "6M": z.number().nullable(),
  YTD: z.number().nullable(),
  "1Y": z.number().nullable(),
  outperformance_count: z.number().min(0).max(7),
  interpretation: z.string(),
});

const MomentumStrengthEnum = z.enum(["strong", "moderate", "weak", "negative"]);

const MomentumClassificationSchema = z.object({
  short_term: MomentumStrengthEnum,
  medium_term: MomentumStrengthEnum,
  long_term: MomentumStrengthEnum,
  overall: MomentumStrengthEnum,
  interpretation: z.string(),
});

const MomentumSignalEnum = z.enum([
  "strong_bullish",
  "bullish",
  "neutral",
  "bearish",
  "strong_bearish",
]);

const TrendConsistencySchema = z.object({
  all_positive: z.boolean(),
  accelerating: z.boolean(),
  decelerating: z.boolean(),
  interpretation: z.string(),
});

export const StockMomentumSchema = z.object({
  symbol: z.string(),
  timestamp: z.string(),
  current_price: z.number(),
  absolute_returns: TimeframeReturnsSchema,
  relative_strength_vs_spy: RelativeStrengthSchema,
  relative_strength_vs_qqq: RelativeStrengthSchema,
  momentum_classification: MomentumClassificationSchema,
  momentum_score: z.number().min(0).max(10),
  momentum_signal: MomentumSignalEnum,
  trend_consistency: TrendConsistencySchema,
  summary: z.string(),
});

export const StockMomentumErrorSchema = z.object({
  symbol: z.string(),
  error: z.string(),
  timestamp: z.string(),
});

export type TimeframeReturns = z.infer<typeof TimeframeReturnsSchema>;
export type RelativeStrength = z.infer<typeof RelativeStrengthSchema>;
export type MomentumStrength = z.infer<typeof MomentumStrengthEnum>;
export type MomentumClassification = z.infer<
  typeof MomentumClassificationSchema
>;
export type MomentumSignal = z.infer<typeof MomentumSignalEnum>;
export type TrendConsistency = z.infer<typeof TrendConsistencySchema>;
export type StockMomentum = z.infer<typeof StockMomentumSchema>;
export type StockMomentumError = z.infer<typeof StockMomentumErrorSchema>;
export type StockMomentumResult = StockMomentum | StockMomentumError;
