/**
 * @fileoverview Yahoo Finance price module types.
 * Defines types for price-related data from Yahoo Finance API.
 */

import type { YahooRawValue } from "./base";

export interface YahooPriceModule {
  maxAge?: number;
  regularMarketPrice?: YahooRawValue;
  regularMarketOpen?: YahooRawValue;
  regularMarketDayHigh?: YahooRawValue;
  regularMarketDayLow?: YahooRawValue;
  regularMarketVolume?: YahooRawValue;
  regularMarketPreviousClose?: YahooRawValue;
  regularMarketChange?: YahooRawValue;
  regularMarketChangePercent?: YahooRawValue;
  longName?: string;
  shortName?: string;
  symbol?: string;
  currency?: string;
  currencySymbol?: string;
  exchange?: string;
  exchangeName?: string;
  quoteType?: string;
  marketState?: string;
  earningsTimestamp?: YahooRawValue;
  earningsTimestampStart?: YahooRawValue;
  earningsTimestampEnd?: YahooRawValue;
}
