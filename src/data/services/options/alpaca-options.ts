/**
 * @fileoverview Alpaca options API client.
 * Provides methods for fetching options data, snapshots, and Greeks from Alpaca.
 * Handles options chain queries and data transformation.
 */

import {
  ALPACA_OPTIONS_DATA_URL,
  ALPACA_TRADING_API_URL,
  getAlpacaHeaders,
} from "../../config";
import { alpacaOptionsClient } from "../../http/resilient-client";
import { formatDate } from "../../utils/date";
import type {
  AlpacaOptionsSnapshotsResponse,
  AlpacaOptionSnapshot,
  AlpacaOptionContractsResponse,
  AlpacaOptionContract,
  AlpacaOptionBarsResponse,
  AlpacaOptionBar,
} from "../../types/options";
import { ALPACA_OPTIONS_CONFIG } from "../../config/technical-analysis";

export interface OptionsSnapshotsParams {
  expirationGte?: string;
  expirationLte?: string;
  strikeGte?: number;
  strikeLte?: number;
  type?: "call" | "put";
  limit?: number;
}

export async function getOptionsSnapshots(
  underlyingSymbol: string,
  params: OptionsSnapshotsParams = {}
): Promise<Record<string, AlpacaOptionSnapshot>> {
  const allSnapshots: Record<string, AlpacaOptionSnapshot> = {};
  let pageToken: string | null = null;
  const maxPages = ALPACA_OPTIONS_CONFIG.MAX_PAGES;
  let pageCount = 0;

  do {
    const queryParams = new URLSearchParams();
    queryParams.set("feed", "indicative");

    if (params.expirationGte) {
      queryParams.set("expiration_date_gte", params.expirationGte);
    }
    if (params.expirationLte) {
      queryParams.set("expiration_date_lte", params.expirationLte);
    }
    if (params.strikeGte !== undefined) {
      queryParams.set("strike_price_gte", params.strikeGte.toString());
    }
    if (params.strikeLte !== undefined) {
      queryParams.set("strike_price_lte", params.strikeLte.toString());
    }
    if (params.type) {
      queryParams.set("type", params.type);
    }
    queryParams.set("limit", (params.limit ?? 100).toString());

    if (pageToken) {
      queryParams.set("page_token", pageToken);
    }

    const url = `${ALPACA_OPTIONS_DATA_URL}/v1beta1/options/snapshots/${underlyingSymbol.toUpperCase()}?${queryParams.toString()}`;

    const response =
      await alpacaOptionsClient.fetch<AlpacaOptionsSnapshotsResponse>(url, {
        method: "GET",
        headers: getAlpacaHeaders(),
      });

    Object.assign(allSnapshots, response.snapshots);

    pageToken = response.next_page_token;
    pageCount++;
  } while (pageToken && pageCount < maxPages);

  return allSnapshots;
}

export interface OptionContractsParams {
  expirationGte?: string;
  expirationLte?: string;
  strikeGte?: number;
  strikeLte?: number;
  type?: "call" | "put";
  limit?: number;
}

export async function getOptionContracts(
  underlyingSymbol: string,
  params: OptionContractsParams = {}
): Promise<AlpacaOptionContract[]> {
  const allContracts: AlpacaOptionContract[] = [];
  let pageToken: string | null = null;
  const maxPages = ALPACA_OPTIONS_CONFIG.MAX_PAGES;
  let pageCount = 0;

  do {
    const queryParams = new URLSearchParams();
    queryParams.set("underlying_symbols", underlyingSymbol.toUpperCase());

    if (params.expirationGte) {
      queryParams.set("expiration_date_gte", params.expirationGte);
    }
    if (params.expirationLte) {
      queryParams.set("expiration_date_lte", params.expirationLte);
    }
    if (params.strikeGte !== undefined) {
      queryParams.set("strike_price_gte", params.strikeGte.toString());
    }
    if (params.strikeLte !== undefined) {
      queryParams.set("strike_price_lte", params.strikeLte.toString());
    }
    if (params.type) {
      queryParams.set("type", params.type);
    }
    queryParams.set("limit", (params.limit ?? 100).toString());

    if (pageToken) {
      queryParams.set("page_token", pageToken);
    }

    const url = `${ALPACA_TRADING_API_URL}/v2/options/contracts?${queryParams.toString()}`;

    const response =
      await alpacaOptionsClient.fetch<AlpacaOptionContractsResponse>(url, {
        method: "GET",
        headers: getAlpacaHeaders(),
      });

    allContracts.push(...(response.option_contracts || []));

    pageToken = response.next_page_token;
    pageCount++;
  } while (pageToken && pageCount < maxPages);

  return allContracts;
}

export async function getOptionBars(
  symbols: string[],
  date?: string
): Promise<Record<string, AlpacaOptionBar[]>> {
  if (symbols.length === 0) {
    return {};
  }

  const today = date ?? formatDate(new Date());
  const allBars: Record<string, AlpacaOptionBar[]> = {};
  const batchSize = 100;

  for (let i = 0; i < symbols.length; i += batchSize) {
    const batch = symbols.slice(i, i + batchSize);
    let pageToken: string | null = null;
    const maxPages = ALPACA_OPTIONS_CONFIG.MAX_PAGES;
    let pageCount = 0;

    do {
      const queryParams = new URLSearchParams();
      queryParams.set("symbols", batch.join(","));
      queryParams.set("timeframe", "1Day");
      queryParams.set("start", today);
      queryParams.set("end", today);
      queryParams.set("limit", "10000");

      if (pageToken) {
        queryParams.set("page_token", pageToken);
      }

      const url = `${ALPACA_OPTIONS_DATA_URL}/v1beta1/options/bars?${queryParams.toString()}`;

      const response =
        await alpacaOptionsClient.fetch<AlpacaOptionBarsResponse>(url, {
          method: "GET",
          headers: getAlpacaHeaders(),
        });

      for (const [symbol, bars] of Object.entries(response.bars || {})) {
        if (!allBars[symbol]) {
          allBars[symbol] = [];
        }
        allBars[symbol].push(...bars);
      }

      pageToken = response.next_page_token;
      pageCount++;
    } while (pageToken && pageCount < maxPages);
  }

  return allBars;
}

interface AlpacaStockQuoteResponse {
  quote: {
    ap: number;
    bp: number;
    as: number;
    bs: number;
    t: string;
  };
  symbol: string;
}

export async function getStockQuote(symbol: string): Promise<number | null> {
  try {
    const url = `${ALPACA_OPTIONS_DATA_URL}/v2/stocks/${symbol.toUpperCase()}/quotes/latest`;

    const response = await alpacaOptionsClient.fetch<AlpacaStockQuoteResponse>(
      url,
      {
        method: "GET",
        headers: getAlpacaHeaders(),
      }
    );

    if (response.quote && response.quote.bp > 0 && response.quote.ap > 0) {
      return (response.quote.bp + response.quote.ap) / 2;
    }

    return null;
  } catch {
    return null;
  }
}
