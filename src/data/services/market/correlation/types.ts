/**
 * @fileoverview Correlation analysis types.
 * Defines types for correlation calculations between stocks and benchmarks.
 * Includes period and dated return types.
 */

import type { CorrelationPeriod } from "@data/types/correlation";

export interface DatedReturn {
  date: string;
  return: number;
}

export const MIN_DATA_POINTS_BY_PERIOD: Record<CorrelationPeriod, number> = {
  "1w": 3,
  "1mo": 15,
  "3mo": 50,
  "6mo": 100,
  "1y": 200,
  "2y": 400,
};
