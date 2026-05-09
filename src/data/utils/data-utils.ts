/**
 * @fileoverview Data transformation utilities.
 * Provides type guards and data transformation helpers for API responses.
 * Handles Yahoo Finance raw value extraction and earnings pattern computation.
 */

import type { EarningsPattern } from "../types/results";
import type { YahooFinancialStatementEntry } from "../types/yahoo";

/**
 * Type guard for Yahoo Finance raw value objects.
 * Yahoo API returns values either as primitives or as objects with { raw: T, fmt?: string }
 */
interface YahooRawValueObject {
  raw: unknown;
  fmt?: string;
}

function isYahooRawValueObject(value: unknown): value is YahooRawValueObject {
  return (
    typeof value === "object" &&
    value !== null &&
    "raw" in value &&
    (value as YahooRawValueObject).raw !== undefined
  );
}

/**
 * Extract a raw value from a Yahoo Finance response object.
 * Handles both primitive values and { raw: T, fmt?: string } objects.
 *
 * @param obj - The object containing the field
 * @param field - The field name to extract
 * @returns The raw value or undefined if not found/invalid
 */
export function getRawValue<T = number>(
  obj: Record<string, unknown> | undefined | null,
  field: string
): T | undefined {
  if (!obj) return undefined;
  const value = obj[field];
  if (value === null || value === undefined) return undefined;

  if (isYahooRawValueObject(value)) {
    // Type assertion is safe here because caller specifies expected T
    return value.raw as T;
  }

  // For primitives, return directly - caller is responsible for correct T
  if (
    typeof value === "number" ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return value as T;
  }

  return undefined;
}

export function getRawValueNonZero<T = number>(
  obj: Record<string, unknown> | undefined | null,
  field: string
): T | undefined {
  const value = getRawValue<T>(obj, field);
  if (typeof value === "number" && value === 0) return undefined;
  return value;
}

export function getDateFromEntry(
  entry: YahooFinancialStatementEntry | undefined
): string {
  if (!entry?.endDate) return "";
  const endDate = entry.endDate;
  if (typeof endDate === "string") return endDate;
  if (typeof endDate === "object") {
    if ("fmt" in endDate && endDate.fmt) return endDate.fmt;
    if ("raw" in endDate && typeof endDate.raw === "number") {
      return new Date(endDate.raw * 1000).toISOString().slice(0, 10);
    }
  }
  return "";
}

export function toDateString(val: unknown): string | null {
  if (!val) return null;
  if (typeof val === "string") return val;
  if (typeof val === "number") {
    return new Date(val * 1000).toISOString().slice(0, 10);
  }
  if (typeof val === "object" && val !== null) {
    const obj = val as { fmt?: string; raw?: unknown };
    if (obj.fmt) return obj.fmt;
    if (obj.raw !== undefined) {
      if (typeof obj.raw === "number") {
        return new Date(obj.raw * 1000).toISOString().slice(0, 10);
      }
      return String(obj.raw);
    }
  }
  return null;
}

export function toNumber(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === "number") return val;
  if (typeof val === "string" && !Number.isNaN(Number(val))) return Number(val);
  if (typeof val === "object" && val !== null) {
    const obj = val as { raw?: unknown; fmt?: string };
    if (typeof obj.raw === "number") return obj.raw;
    if (typeof obj.fmt === "string" && !Number.isNaN(Number(obj.fmt)))
      return Number(obj.fmt);
  }
  return null;
}

interface EarningsHistoryRecord {
  outcome: "beat" | "miss" | "inline" | "unknown";
  surprise: number | null;
}

export function computeEarningsPattern(
  entries: Array<{
    epsActual?: unknown;
    epsEstimate?: unknown;
    surprisePercent?: unknown;
    surprise?: unknown;
  }>
): EarningsPattern | null {
  if (!entries.length) return null;

  const records: EarningsHistoryRecord[] = entries.map(entry => {
    const actual = toNumber(entry?.epsActual);
    const estimate = toNumber(entry?.epsEstimate);
    const surprise = toNumber(entry?.surprisePercent ?? entry?.surprise);
    let outcome: "beat" | "miss" | "inline" | "unknown" = "unknown";

    if (typeof actual === "number" && typeof estimate === "number") {
      if (actual > estimate) outcome = "beat";
      else if (actual < estimate) outcome = "miss";
      else outcome = "inline";
    } else if (typeof surprise === "number") {
      if (surprise > 0) outcome = "beat";
      else if (surprise < 0) outcome = "miss";
      else outcome = "inline";
    }

    return {
      outcome,
      surprise:
        typeof surprise === "number" ? Math.round(surprise * 100) / 100 : null,
    };
  });

  const beats = records.filter(r => r.outcome === "beat").length;
  const misses = records.filter(r => r.outcome === "miss").length;
  const inline = records.filter(r => r.outcome === "inline").length;
  const unknown = records.filter(r => r.outcome === "unknown").length;

  const last4 = records.slice(0, 4);
  const beatsLast4 = last4.filter(r => r.outcome === "beat").length;
  const missesLast4 = last4.filter(r => r.outcome === "miss").length;

  const surprises = records
    .map(r => r.surprise)
    .filter((v): v is number => typeof v === "number");
  const avgSurprise =
    surprises.length > 0
      ? Math.round(
          (surprises.reduce((a, b) => a + b, 0) / surprises.length) * 100
        ) / 100
      : null;

  let consecutiveBeats = 0;
  let consecutiveMisses = 0;
  for (const r of records) {
    if (r.outcome === "beat") {
      if (consecutiveMisses === 0) consecutiveBeats++;
      else break;
    } else if (r.outcome === "miss") {
      if (consecutiveBeats === 0) consecutiveMisses++;
      else break;
    } else {
      break;
    }
  }

  let trend: EarningsPattern["trend"] = "mixed";
  if (consecutiveBeats >= 3 || beatsLast4 >= 3) trend = "consistent_beater";
  else if (consecutiveMisses >= 3 || missesLast4 >= 3)
    trend = "consistent_misser";
  else if (avgSurprise !== null && avgSurprise > 0) trend = "generally_beating";
  else if (avgSurprise !== null && avgSurprise < 0) trend = "generally_missing";

  return {
    total_quarters: records.length,
    beats,
    misses,
    inline,
    unknown,
    beats_last_4: beatsLast4,
    misses_last_4: missesLast4,
    average_surprise_percent: avgSurprise,
    consecutive_beats: consecutiveBeats,
    consecutive_misses: consecutiveMisses,
    trend,
  };
}
