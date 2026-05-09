/**
 * @fileoverview Service utility functions.
 * Provides common utility functions used by service layer.
 * Includes bar sorting, date parsing, and data validation helpers.
 */

import type { Bar } from "../types";
import { createServiceLogger } from "./logger";

const log = createServiceLogger("ServiceUtils");

export interface ErrorResponse {
  symbol: string;
  error: string;
  timestamp: string;
}

export function createErrorResponse(
  symbol: string,
  errorMessage: string,
  additionalFields?: Record<string, unknown>
): ErrorResponse & Record<string, unknown> {
  return {
    symbol,
    error: errorMessage,
    timestamp: new Date().toISOString(),
    ...additionalFields,
  };
}

export function createInsufficientDataResponse<
  T extends ErrorResponse = ErrorResponse,
>(symbol: string, barsCount: number, minRequired: number): T {
  return createErrorResponse(
    symbol,
    `Insufficient data: only ${barsCount} bars available, need at least ${minRequired}`
  ) as T;
}

export function sortBarsByDate(bars: Bar[]): Bar[] {
  return [...bars].sort(
    (a, b) => new Date(a.t).getTime() - new Date(b.t).getTime()
  );
}

export function parseBarDate(isoString: string): Date {
  const datePart = isoString.split("T")[0];
  if (!datePart) {
    return new Date(NaN);
  }
  const parts = datePart.split("-").map(Number);
  const year = parts[0] ?? 0;
  const month = parts[1] ?? 1;
  const day = parts[2] ?? 1;
  return new Date(year, month - 1, day, 12, 0, 0);
}

export function getBarDateString(bar: Bar): string {
  return bar.t.split("T")[0] ?? "";
}

export function findPriceAtOrBeforeDate(
  bars: Bar[],
  targetDate: Date
): number | null {
  const targetStr = targetDate.toISOString().split("T")[0];
  for (let i = bars.length - 1; i >= 0; i--) {
    const bar = bars[i];
    if (!bar) continue;
    const barDate = bar.t.split("T")[0];
    if (barDate && barDate <= (targetStr ?? "")) {
      return bar.c;
    }
  }
  return null;
}

export function withServiceErrorHandling<T extends object>(
  serviceName: string,
  symbol: string,
  fn: () => Promise<T>
): Promise<T | ErrorResponse> {
  return fn().catch(error => {
    const message = error instanceof Error ? error.message : "Unknown error";
    log.error(`Error for ${symbol}`, error, { service: serviceName, symbol });
    return createErrorResponse(symbol, message);
  });
}

export function clampScore(score: number, defaultValue = 5): number {
  if (isNaN(score)) return defaultValue;
  return Math.max(0, Math.min(10, score));
}
