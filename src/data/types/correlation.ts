/**
 * @fileoverview Correlation analysis types.
 * Defines types and Zod schemas for correlation data.
 * Includes correlation strength, pairs, and matrix result types.
 */

import { z } from "zod";

export const CorrelationStrengthSchema = z.enum([
  "high",
  "moderate",
  "low",
  "none",
]);
export type CorrelationStrength = z.infer<typeof CorrelationStrengthSchema>;

export const CorrelationPairSchema = z.object({
  pair: z.string(),
  correlation: z.number(),
  strength: CorrelationStrengthSchema,
});
export type CorrelationPair = z.infer<typeof CorrelationPairSchema>;

export const BenchmarkCorrelationsSchema = z.object({
  benchmark: z.string(),
  correlations: z.record(z.string(), z.number()),
});
export type BenchmarkCorrelations = z.infer<typeof BenchmarkCorrelationsSchema>;

export const CorrelationSummarySchema = z.object({
  highest_correlation: z.object({
    pair: z.string(),
    value: z.number(),
  }),
  lowest_correlation: z.object({
    pair: z.string(),
    value: z.number(),
  }),
  average_correlation: z.number(),
  average_abs_correlation: z.number(),
  pairs_above_80: z.number(),
  pairs_above_60: z.number(),
});
export type CorrelationSummary = z.infer<typeof CorrelationSummarySchema>;

export const CorrelationMatrixResultSchema = z.object({
  symbols: z.array(z.string()),
  period: z.string(),
  trading_days: z.number(),
  matrix: z.array(z.array(z.number())),
  pairs: z.array(CorrelationPairSchema),
  benchmark_correlations: BenchmarkCorrelationsSchema.nullable(),
  summary: CorrelationSummarySchema,
  warnings: z.array(z.string()),
});
export type CorrelationMatrixResult = z.infer<
  typeof CorrelationMatrixResultSchema
>;

export const CorrelationPeriodSchema = z.enum([
  "1w",
  "1mo",
  "3mo",
  "6mo",
  "1y",
  "2y",
]);
export type CorrelationPeriod = z.infer<typeof CorrelationPeriodSchema>;

export const PERIOD_TO_DAYS: Record<CorrelationPeriod, number> = {
  "1w": 5,
  "1mo": 21,
  "3mo": 63,
  "6mo": 126,
  "1y": 252,
  "2y": 504,
};
