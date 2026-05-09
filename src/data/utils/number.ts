/**
 * @fileoverview Number calculation utilities.
 * Provides statistical calculations (median, standard deviation).
 * Includes Yahoo Finance number parsing utilities.
 */

interface YahooFormattedNumber {
  raw: number;
  fmt?: string;
  longFmt?: string;
}

export function extractNumber(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  if (typeof value === "number") return value;
  if (typeof value === "object" && value !== null && "raw" in value) {
    const raw = (value as YahooFormattedNumber).raw;
    return typeof raw === "number" ? raw : null;
  }
  return null;
}

export function extractNumberWithPct(
  value: unknown,
  multiplier = 100
): number | null {
  const num = extractNumber(value);
  return num !== null ? Math.round(num * multiplier * 100) / 100 : null;
}

export function round(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 !== 0) {
    return sorted[mid] ?? 0;
  }
  const midVal = sorted[mid] ?? 0;
  const midPrevVal = sorted[mid - 1] ?? 0;
  return (midPrevVal + midVal) / 2;
}

export function standardDeviation(values: number[]): number {
  if (values.length === 0) return 0;
  const avg = mean(values);
  const squaredDiffs = values.map(v => Math.pow(v - avg, 2));
  return Math.sqrt(mean(squaredDiffs));
}
