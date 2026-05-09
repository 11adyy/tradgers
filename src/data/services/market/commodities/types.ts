/**
 * @fileoverview Commodities data types.
 * Defines types for commodities (gold, silver, oil) data.
 * Includes chart response and signal types.
 */

import type { Bar } from "@data/types";

export interface YahooChartResponse {
  chart?: {
    result?: Array<{
      meta?: {
        regularMarketPrice?: number;
        currency?: string;
        exchangeName?: string;
      };
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: (number | null)[];
          high?: (number | null)[];
          low?: (number | null)[];
          close?: (number | null)[];
          volume?: (number | null)[];
        }>;
      };
    }>;
    error?: {
      code?: string;
      description?: string;
    };
  };
}

export interface YahooQuoteResponse {
  quoteResponse?: {
    result?: Array<{
      regularMarketPrice?: number;
      regularMarketTime?: number;
    }>;
  };
}

export interface CommodityConfig {
  symbol: string;
  category: "commodities" | "currencies";
  key: string;
  name: string;
  unit: string;
  contract: string;
}

export interface ChartData {
  bars: Bar[];
  currentPrice: number | null;
  lastTimestamp: string | null;
}

export interface SignalData {
  change1WPct: number;
  change1MPct: number;
  trend: string;
  strength: number;
  volatility: number | null;
}
