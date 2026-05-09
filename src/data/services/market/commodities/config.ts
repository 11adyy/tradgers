/**
 * @fileoverview Commodities configuration.
 * Defines configuration for commodity tracking.
 * Includes symbols for gold, silver, and crude oil futures.
 */

import type { CommodityConfig } from "./types";

export const COMMODITY_CONFIG: CommodityConfig[] = [
  {
    symbol: "GC=F", // Gold Futures (COMEX)
    category: "commodities",
    key: "gold",
    name: "Gold Futures ($/oz)",
    unit: "USD per troy ounce",
    contract: "COMEX 100 oz",
  },
  {
    symbol: "CL=F", // WTI Crude Oil Futures (NYMEX)
    category: "commodities",
    key: "crude_oil",
    name: "WTI Crude Oil Futures ($/bbl)",
    unit: "USD per barrel",
    contract: "NYMEX 1,000 barrels",
  },
  {
    symbol: "SI=F", // Silver Futures (COMEX)
    category: "commodities",
    key: "silver",
    name: "Silver Futures ($/oz)",
    unit: "USD per troy ounce",
    contract: "COMEX 5,000 oz",
  },
  {
    symbol: "HG=F", // Copper Futures (COMEX)
    category: "commodities",
    key: "copper",
    name: "Copper Futures ($/lb)",
    unit: "USD per pound",
    contract: "COMEX 25,000 lbs",
  },
  {
    symbol: "DX-Y.NYB", // US Dollar Index
    category: "currencies",
    key: "us_dollar",
    name: "US Dollar Index (DXY)",
    unit: "index value",
    contract: "ICE Dollar Index",
  },
];

export const VIX_SYMBOL = "^VIX";
export const STALE_DATA_THRESHOLD_MINUTES = 60;
