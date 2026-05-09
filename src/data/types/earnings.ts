/**
 * @fileoverview Earnings-related types.
 * Defines types and Zod schemas for earnings data.
 * Includes earnings entries, patterns, and result types.
 */

import { z } from "zod";

export const EarningsEntrySchema = z.object({
  symbol: z.string(),
  next_earnings: z.string().nullable(),
  days_until: z.number().nullable(),
});

export const BatchEarningsSchema = z.object({
  timestamp: z.string(),
  earnings_dates: z.array(EarningsEntrySchema),
  earnings_imminent: z.array(z.string()),
  earnings_soon: z.array(z.string()),
});

export const BatchEarningsErrorSchema = z.object({
  error: z.string(),
  timestamp: z.string(),
});

export type EarningsEntry = z.infer<typeof EarningsEntrySchema>;
export type BatchEarnings = z.infer<typeof BatchEarningsSchema>;
export type BatchEarningsError = z.infer<typeof BatchEarningsErrorSchema>;
export type BatchEarningsResult = BatchEarnings | BatchEarningsError;
