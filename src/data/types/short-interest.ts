/**
 * @fileoverview Short interest types.
 * Defines types and Zod schemas for short interest data.
 * Includes squeeze potential and short data metrics.
 */

import { z } from "zod";

export const ShortDataSchema = z.object({
  shares_short: z.number().nullable(),
  short_percent_of_float: z.number().nullable(),
  short_ratio: z.number().nullable(),
  avg_daily_volume_10d: z.number().nullable(),
});

export const SqueezePotentialSchema = z.object({
  risk_score: z.number().min(0).max(10),
  signal: z.enum([
    "high_squeeze_risk",
    "moderate_squeeze_risk",
    "low_squeeze_risk",
  ]),
  interpretation: z.string(),
});

export const ContrarianSignalSchema = z.object({
  signal: z.enum([
    "strong_contrarian_buy",
    "contrarian_buy",
    "neutral",
    "contrarian_sell",
  ]),
  confidence: z.enum(["high", "medium", "low"]),
  interpretation: z.string(),
});

export const ShortInterestSchema = z.object({
  symbol: z.string(),
  timestamp: z.string(),
  as_of_date: z.string().nullable(),
  data_age_days: z.number().nullable(),
  freshness_warning: z.string().nullable(),
  short_data: ShortDataSchema.nullable(),
  squeeze_potential: SqueezePotentialSchema,
  contrarian_signal: ContrarianSignalSchema,
  summary: z.string(),
});

export const ShortInterestErrorSchema = z.object({
  symbol: z.string(),
  error: z.string(),
  timestamp: z.string(),
});

export type ShortData = z.infer<typeof ShortDataSchema>;
export type SqueezePotential = z.infer<typeof SqueezePotentialSchema>;
export type ContrarianSignal = z.infer<typeof ContrarianSignalSchema>;
export type ShortInterest = z.infer<typeof ShortInterestSchema>;
export type ShortInterestError = z.infer<typeof ShortInterestErrorSchema>;
export type ShortInterestResult = ShortInterest | ShortInterestError;
