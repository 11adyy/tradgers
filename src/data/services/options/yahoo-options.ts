/**
 * @fileoverview Yahoo Finance options data service.
 * Provides methods for fetching options data from Yahoo Finance.
 * Scrapes options chain data for put/call volume and open interest.
 */

import { getYahooAuth } from "../../clients/yahoo-auth";

export interface YahooOptionsData {
  putVolume: number;
  callVolume: number;
  putOi: number;
  callOi: number;
  putCount: number;
  callCount: number;
  hasVolumeData: boolean;
  hasOiData: boolean;
  source: "yahoo";
}

interface YahooOptionQuote {
  contractSymbol?: string;
  volume?: number;
  openInterest?: number;
  strike?: number;
  expiration?: number;
}

interface YahooOptionsChain {
  expirationDate?: number;
  calls?: YahooOptionQuote[];
  puts?: YahooOptionQuote[];
}

interface YahooOptionsResponse {
  optionChain?: {
    result?: Array<{
      underlyingSymbol?: string;
      expirationDates?: number[]; // Unix timestamps
      options?: YahooOptionsChain[];
    }>;
    error?: unknown;
  };
}

const YAHOO_OPTIONS_URL = "https://query1.finance.yahoo.com/v7/finance/options";

export async function getYahooOptionsData(
  symbol: string,
  expirationGte?: string,
  expirationLte?: string
): Promise<YahooOptionsData> {
  const yahooAuth = getYahooAuth();

  let putVolume = 0;
  let callVolume = 0;
  let putOi = 0;
  let callOi = 0;
  let putCount = 0;
  let callCount = 0;
  let hasVolumeData = false;
  let hasOiData = false;

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const startDate = expirationGte
    ? new Date(expirationGte + "T00:00:00Z")
    : today;
  const endDate = expirationLte
    ? new Date(expirationLte + "T23:59:59Z")
    : new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);

  const initialResponse = await yahooAuth.get<YahooOptionsResponse>(
    `${YAHOO_OPTIONS_URL}/${symbol.toUpperCase()}`
  );

  if (
    initialResponse.status !== 200 ||
    !initialResponse.data?.optionChain?.result?.[0]
  ) {
    return {
      putVolume: 0,
      callVolume: 0,
      putOi: 0,
      callOi: 0,
      putCount: 0,
      callCount: 0,
      hasVolumeData: false,
      hasOiData: false,
      source: "yahoo",
    };
  }

  const result = initialResponse.data.optionChain.result[0];
  const expirationDates = result.expirationDates ?? [];

  // Filter expiration dates within range
  const filteredDates = expirationDates.filter(timestamp => {
    const d = new Date(timestamp * 1000);
    return d >= startDate && d <= endDate;
  });

  // Fetch options for each expiration date
  for (const expTimestamp of filteredDates) {
    const optionsResponse = await yahooAuth.get<YahooOptionsResponse>(
      `${YAHOO_OPTIONS_URL}/${symbol.toUpperCase()}`,
      { date: expTimestamp.toString() }
    );

    if (
      optionsResponse.status !== 200 ||
      !optionsResponse.data?.optionChain?.result?.[0]?.options?.[0]
    ) {
      continue;
    }

    const chain = optionsResponse.data.optionChain.result[0].options[0];

    if (chain.calls) {
      for (const call of chain.calls) {
        callCount++;

        const vol = call.volume ?? 0;
        if (vol > 0) {
          callVolume += vol;
          hasVolumeData = true;
        }

        const oi = call.openInterest ?? 0;
        if (oi > 0) {
          callOi += oi;
          hasOiData = true;
        }
      }
    }

    if (chain.puts) {
      for (const put of chain.puts) {
        putCount++;

        const vol = put.volume ?? 0;
        if (vol > 0) {
          putVolume += vol;
          hasVolumeData = true;
        }

        const oi = put.openInterest ?? 0;
        if (oi > 0) {
          putOi += oi;
          hasOiData = true;
        }
      }
    }
  }

  return {
    putVolume,
    callVolume,
    putOi,
    callOi,
    putCount,
    callCount,
    hasVolumeData,
    hasOiData,
    source: "yahoo",
  };
}
