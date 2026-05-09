/**
 * @fileoverview Alpaca Markets API client.
 * Provides methods for fetching market data, stock bars, quotes, news, and account/position data.
 * Includes caching for bar data to reduce API calls.
 */

import "dotenv/config";
import { LRUCache } from "lru-cache";
import { getConfig, ALPACA_DATA_URL, ALPACA_TRADING_API_URL } from "../config";
import { alpacaClient as resilientAlpacaClient } from "../http/resilient-client";
import { APIError } from "../errors";
import type {
  Bar,
  Quote,
  AlpacaAccount,
  AlpacaPosition,
  MarketCalendarDay,
} from "../types";

const BARS_CACHE_TTL_MS = 5 * 60 * 1000;
const BARS_CACHE_MAX_ENTRIES = 500;
const DEFAULT_BARS_LIMIT = 400;

export interface AlpacaNewsArticle {
  id: number;
  headline: string;
  summary: string;
  author: string;
  source: string;
  url: string;
  created_at: string;
  updated_at: string;
  symbols: string[];
  images: Array<{ size: string; url: string }>;
  content?: string;
}

export class AlpacaClient {
  private barsCache = new LRUCache<string, { bars: Bar[] }>({
    max: BARS_CACHE_MAX_ENTRIES,
    ttl: BARS_CACHE_TTL_MS,
  });

  private getHeaders(): Record<string, string> {
    const config = getConfig();
    return {
      "APCA-API-KEY-ID": config.ALPACA_API_KEY,
      "APCA-API-SECRET-KEY": config.ALPACA_SECRET_KEY,
    };
  }

  private async fetch<T>(url: string, options: RequestInit = {}): Promise<T> {
    const headers = {
      ...this.getHeaders(),
      ...(options.headers as Record<string, string> | undefined),
    };

    return resilientAlpacaClient.fetch<T>(url, {
      ...options,
      headers,
    });
  }

  async getLatestTrade(
    symbol: string
  ): Promise<{ trade: { p: number; s: number; t: string } }> {
    try {
      return await this.fetch(
        `${ALPACA_DATA_URL}/v2/stocks/${symbol}/trades/latest`
      );
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new APIError(
        `Failed to get latest trade for ${symbol}: ${detail}`,
        "Alpaca",
        error instanceof APIError ? error.statusCode : undefined
      );
    }
  }

  async getLatestQuote(
    symbol: string,
    feed: "iex" | "sip" = "iex"
  ): Promise<Quote> {
    try {
      const params = new URLSearchParams({ feed });
      const response = await this.fetch<{ quote: Quote }>(
        `${ALPACA_DATA_URL}/v2/stocks/${symbol.toUpperCase()}/quotes/latest?${params.toString()}`
      );
      if (response.quote && typeof response.quote === "object") {
        return response.quote;
      }
      // Alpaca API may return Quote directly in some cases
      if (
        typeof response === "object" &&
        response !== null &&
        ("ap" in response || "bp" in response)
      ) {
        return response as unknown as Quote;
      }
      throw new Error("Invalid quote response structure");
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new APIError(
        `Failed to get latest quote for ${symbol}: ${detail}`,
        "Alpaca",
        error instanceof APIError ? error.statusCode : undefined
      );
    }
  }

  async getBars(
    symbol: string,
    timeframe: string = "1Day",
    limit: number = DEFAULT_BARS_LIMIT,
    start?: string,
    feed: "iex" | "sip" = "iex"
  ): Promise<{ bars: Bar[] }> {
    const cacheKey = `${symbol}:${timeframe}:${limit}:${start || ""}:${feed}`;
    const cached = this.barsCache.get(cacheKey);

    if (cached) {
      return cached;
    }

    try {
      const params: Record<string, string | number> = {
        timeframe,
        limit,
        adjustment: "all",
        feed,
      };

      if (start) {
        params.start = start;
      }

      const queryString = new URLSearchParams(
        Object.entries(params).map(([k, v]) => [k, String(v)])
      ).toString();

      const data = await this.fetch<{ bars: Bar[] }>(
        `${ALPACA_DATA_URL}/v2/stocks/${symbol.toUpperCase()}/bars?${queryString}`
      );

      this.barsCache.set(cacheKey, data);
      return data;
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new APIError(
        `Failed to get bars for ${symbol}: ${detail}`,
        "Alpaca",
        error instanceof APIError ? error.statusCode : undefined
      );
    }
  }

  async getStockNews(
    symbols: string[],
    limit: number = 10,
    daysBack: number = 7
  ): Promise<AlpacaNewsArticle[]> {
    const start = new Date();
    start.setDate(start.getDate() - daysBack);

    const params = new URLSearchParams({
      symbols: symbols.map(s => s.toUpperCase()).join(","),
      limit: limit.toString(),
      start: start.toISOString(),
      sort: "DESC",
    });

    const data = await this.fetch<{ news: AlpacaNewsArticle[] }>(
      `${ALPACA_DATA_URL}/v1beta1/news?${params.toString()}`
    );
    return data.news || [];
  }

  async getAccount(): Promise<AlpacaAccount> {
    try {
      return await this.fetch<AlpacaAccount>(
        `${ALPACA_TRADING_API_URL}/v2/account`
      );
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new APIError(
        `Failed to get Alpaca account: ${detail}`,
        "Alpaca",
        error instanceof APIError ? error.statusCode : undefined
      );
    }
  }

  async getPositions(): Promise<AlpacaPosition[]> {
    try {
      return await this.fetch<AlpacaPosition[]>(
        `${ALPACA_TRADING_API_URL}/v2/positions`
      );
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new APIError(
        `Failed to get Alpaca positions: ${detail}`,
        "Alpaca",
        error instanceof APIError ? error.statusCode : undefined
      );
    }
  }

  async getMarketCalendar(
    start: string,
    end: string
  ): Promise<MarketCalendarDay[]> {
    try {
      const params = new URLSearchParams({ start, end });
      return await this.fetch<MarketCalendarDay[]>(
        `${ALPACA_TRADING_API_URL}/v2/calendar?${params.toString()}`
      );
    } catch (error) {
      throw new APIError(
        "Failed to get market calendar",
        "Alpaca",
        error instanceof APIError ? error.statusCode : undefined
      );
    }
  }
}

export const alpacaClient = new AlpacaClient();
