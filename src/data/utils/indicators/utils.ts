/**
 * @fileoverview Utility functions for technical indicators.
 * Provides common rounding and date calculation utilities.
 */

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function getPeriodStartDate(period: string): string {
  const now = new Date();
  const minDaysForSma200 = 300;
  let daysBack: number;

  switch (period) {
    case "3m":
      daysBack = Math.max(90, minDaysForSma200);
      break;
    case "6m":
      daysBack = Math.max(180, minDaysForSma200);
      break;
    case "1y":
    default:
      daysBack = Math.max(365, minDaysForSma200);
      break;
  }

  const startDate = new Date(now.getTime() - daysBack * 24 * 60 * 60 * 1000);
  return startDate.toISOString().split("T")[0] ?? "";
}
