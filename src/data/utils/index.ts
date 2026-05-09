/**
 * @fileoverview Utility functions index.
 * Re-exports all utility functions and constants.
 * Provides single import point for data processing, calculations, and indicators.
 */

export * from "./data-utils";
export * from "./options-parser";
export * from "./date";
export * from "./batch-processor";
export * from "./mcp-utils";
export * from "./signal";
export * from "./summary";
export * from "./service";
export * from "./number";
export * from "./options";

export {
  DAY_MS,
  LOOKBACK_MONTHS,
  BARS_LIMIT,
  COMMODITY_LOOKBACK_DAYS,
  LOOKBACK_1D,
  LOOKBACK_1W,
  LOOKBACK_1M,
  LOOKBACK_3M,
  SLACK_1D,
  SLACK_1W,
  SLACK_1M,
  SLACK_3M,
  percentageChange,
  closestPriorClose,
  findFirstBarOfYear,
  sortBarsAsc,
  calculateVolumeMetrics,
  calculateReturns,
  round2,
} from "./price";

export {
  round4,
  calculateSMA,
  calculateEMA,
  calculateRSI,
  calculateMACD,
  calculateBollingerBands,
  calculateVolumeMetricsTechnical,
  detectGoldenDeathCross,
  detectMacdCrossover,
  getPeriodStartDate,
} from "./indicators";
export type { MacdResult, BollingerResult } from "./indicators";

export * from "./pivot-points";
export * from "./swing-detection";
export * from "./volume-clusters";
export * from "./volatility";
