/**
 * @fileoverview Correlation services index.
 * Re-exports correlation calculation and analysis services.
 * Provides single import point for correlation matrix and pair analysis.
 */

export { CorrelationService, correlationService } from "./service";
export { type DatedReturn, MIN_DATA_POINTS_BY_PERIOD } from "./types";
export {
  calculateCorrelation,
  calculateDatedReturns,
  findCommonDates,
  alignReturnsByDate,
  calculateCorrelationMatrix,
  classifyCorrelationStrength,
  extractPairs,
  calculateSummary,
} from "./calculator";
