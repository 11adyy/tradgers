/**
 * @fileoverview Support and resistance types.
 * Defines types and Zod schemas for support/resistance analysis.
 * Includes level types, strength classifications, and result types.
 */

import { z } from "zod";

// Input schema
export const SupportResistanceInputSchema = z.object({
  symbol: z.string().min(1).max(10),
  lookback_days: z.number().int().min(20).max(500).optional().default(252),
});

export type SupportResistanceInput = z.infer<
  typeof SupportResistanceInputSchema
>;

// Level types
export const LevelStrengthSchema = z.enum(["strong", "moderate", "weak"]);
export const SupportLevelTypeSchema = z.enum([
  "swing_low",
  "volume_cluster",
  "moving_average",
  "pivot",
]);
export const ResistanceLevelTypeSchema = z.enum([
  "swing_high",
  "volume_cluster",
  "moving_average",
  "pivot",
]);

export type LevelStrength = z.infer<typeof LevelStrengthSchema>;
export type SupportLevelType = z.infer<typeof SupportLevelTypeSchema>;
export type ResistanceLevelType = z.infer<typeof ResistanceLevelTypeSchema>;

// Support/Resistance level schemas
export const SupportLevelSchema = z.object({
  price: z.number(),
  strength: LevelStrengthSchema,
  type: SupportLevelTypeSchema,
  touches: z.number().int().min(0),
  last_tested: z.string(),
});

export const ResistanceLevelSchema = z.object({
  price: z.number(),
  strength: LevelStrengthSchema,
  type: ResistanceLevelTypeSchema,
  touches: z.number().int().min(0),
  last_tested: z.string(),
});

export type SupportLevel = z.infer<typeof SupportLevelSchema>;
export type ResistanceLevel = z.infer<typeof ResistanceLevelSchema>;

// Key levels
export const KeyLevelsSchema = z.object({
  nearest_support: z.number().nullable(),
  nearest_resistance: z.number().nullable(),
  distance_to_support_pct: z.number().nullable(),
  distance_to_resistance_pct: z.number().nullable(),
});

export type KeyLevels = z.infer<typeof KeyLevelsSchema>;

// Risk/Reward
export const RiskRewardAssessmentSchema = z.enum([
  "favorable",
  "neutral",
  "unfavorable",
]);

export const RiskRewardSchema = z.object({
  ratio: z.number().nullable(),
  potential_upside_pct: z.number().nullable(),
  potential_downside_pct: z.number().nullable(),
  assessment: RiskRewardAssessmentSchema,
});

export type RiskRewardAssessment = z.infer<typeof RiskRewardAssessmentSchema>;
export type RiskReward = z.infer<typeof RiskRewardSchema>;

// Pivot points
export const DailyPivotSchema = z.object({
  pivot: z.number(),
  r1: z.number(),
  r2: z.number(),
  r3: z.number(),
  s1: z.number(),
  s2: z.number(),
  s3: z.number(),
});

export const PivotPointsSchema = z.object({
  daily: DailyPivotSchema,
});

export type DailyPivot = z.infer<typeof DailyPivotSchema>;
export type PivotPoints = z.infer<typeof PivotPointsSchema>;

// 52-week range
export const FiftyTwoWeekSchema = z.object({
  high: z.number(),
  low: z.number(),
  current_position_pct: z.number(),
});

export type FiftyTwoWeek = z.infer<typeof FiftyTwoWeekSchema>;

// Main result schema
export const SupportResistanceSchema = z.object({
  symbol: z.string(),
  timestamp: z.string(),
  current_price: z.number(),
  support_levels: z.array(SupportLevelSchema),
  resistance_levels: z.array(ResistanceLevelSchema),
  key_levels: KeyLevelsSchema,
  risk_reward: RiskRewardSchema,
  pivot_points: PivotPointsSchema,
  fifty_two_week: FiftyTwoWeekSchema,
  summary: z.string(),
});

export type SupportResistance = z.infer<typeof SupportResistanceSchema>;

// Error schema
export const SupportResistanceErrorSchema = z.object({
  symbol: z.string(),
  error: z.string(),
  timestamp: z.string(),
});

export type SupportResistanceError = z.infer<
  typeof SupportResistanceErrorSchema
>;
export type SupportResistanceResult =
  | SupportResistance
  | SupportResistanceError;
