/**
 * @fileoverview Commodities services index.
 * Re-exports commodities tracking and analysis services.
 * Provides single import point for gold, silver, and crude oil futures.
 */

export { CommodityService, commodityService } from "./service";
export {
  COMMODITY_CONFIG,
  VIX_SYMBOL,
  STALE_DATA_THRESHOLD_MINUTES,
} from "./config";
export {
  type YahooChartResponse,
  type YahooQuoteResponse,
  type CommodityConfig,
  type ChartData,
  type SignalData,
} from "./types";
export {
  classifyTrend,
  checkDataStaleness,
  calculateConfidence,
  calculateMarketSignals,
} from "./signals";
