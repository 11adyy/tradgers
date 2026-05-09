/**
 * @fileoverview Technical indicator types.
 * Defines types and Zod schemas for technical indicators.
 * Includes RSI, MACD, Bollinger Bands, and support/resistance types.
 */

import { z } from "zod";

export const RsiSchema = z.object({
  value: z.number(),
  period: z.number(),
  signal: z.enum(["oversold", "neutral", "overbought"]),
  interpretation: z.string(),
});

export const MacdSchema = z.object({
  macd_line: z.number(),
  signal_line: z.number(),
  histogram: z.number(),
  signal: z.enum(["bullish_crossover", "bearish_crossover", "neutral"]),
  interpretation: z.string(),
});

export const MovingAveragesSchema = z.object({
  sma_50: z.number(),
  sma_200: z.number().nullable(),
  ema_20: z.number(),
  price_vs_sma50: z.number(),
  price_vs_sma200: z.number().nullable(),
  golden_cross: z.boolean(),
  interpretation: z.string(),
});

export const BollingerBandsSchema = z.object({
  upper: z.number(),
  middle: z.number(),
  lower: z.number(),
  bandwidth: z.number(),
  position: z.number(),
  signal: z.enum([
    "above_upper",
    "below_lower",
    "near_upper",
    "near_lower",
    "neutral",
  ]),
  interpretation: z.string(),
});

export const VolumeAnalysisSchema = z.object({
  current: z.number(),
  avg_20d: z.number(),
  volume_ratio: z.number(),
  signal: z.enum(["above_average", "below_average", "neutral"]),
  interpretation: z.string(),
});

export const IndicatorsSchema = z.object({
  rsi: RsiSchema,
  macd: MacdSchema,
  moving_averages: MovingAveragesSchema,
  bollinger_bands: BollingerBandsSchema,
  volume: VolumeAnalysisSchema,
});

export const PriceSchema = z.object({
  current: z.number(),
  change_1d: z.number(),
  change_1d_pct: z.number(),
});

export const TechnicalIndicatorsSchema = z.object({
  symbol: z.string(),
  timestamp: z.string(),
  price: PriceSchema,
  indicators: IndicatorsSchema,
  overall_technical_score: z.number().min(0).max(10),
  overall_signal: z.enum(["bullish", "bearish", "neutral"]),
  summary: z.string(),
});

export type Rsi = z.infer<typeof RsiSchema>;
export type Macd = z.infer<typeof MacdSchema>;
export type MovingAverages = z.infer<typeof MovingAveragesSchema>;
export type BollingerBands = z.infer<typeof BollingerBandsSchema>;
export type VolumeAnalysis = z.infer<typeof VolumeAnalysisSchema>;
export type Indicators = z.infer<typeof IndicatorsSchema>;
export type Price = z.infer<typeof PriceSchema>;
export type TechnicalIndicators = z.infer<typeof TechnicalIndicatorsSchema>;

export const TechnicalIndicatorsErrorSchema = z.object({
  symbol: z.string(),
  error: z.string(),
  timestamp: z.string(),
});

export type TechnicalIndicatorsError = z.infer<
  typeof TechnicalIndicatorsErrorSchema
>;
export type TechnicalIndicatorsResult =
  | TechnicalIndicators
  | TechnicalIndicatorsError;
