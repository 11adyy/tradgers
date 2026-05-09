/**
 * @fileoverview Yahoo Finance summary detail module types.
 * Defines types for summary detail information from Yahoo Finance API.
 */

import type { YahooRawValue } from "./base";

export interface YahooSummaryDetailModule {
  maxAge?: number;
  priceHint?: YahooRawValue;
  previousClose?: YahooRawValue;
  open?: YahooRawValue;
  dayLow?: YahooRawValue;
  dayHigh?: YahooRawValue;
  regularMarketPreviousClose?: YahooRawValue;
  regularMarketOpen?: YahooRawValue;
  regularMarketDayLow?: YahooRawValue;
  regularMarketDayHigh?: YahooRawValue;
  dividendRate?: YahooRawValue;
  dividendYield?: YahooRawValue;
  exDividendDate?: YahooRawValue;
  payoutRatio?: YahooRawValue;
  fiveYearAvgDividendYield?: YahooRawValue;
  beta?: YahooRawValue;
  trailingPE?: YahooRawValue;
  forwardPE?: YahooRawValue;
  volume?: YahooRawValue;
  regularMarketVolume?: YahooRawValue;
  averageVolume?: YahooRawValue;
  averageVolume10days?: YahooRawValue;
  averageDailyVolume10Day?: YahooRawValue;
  bid?: YahooRawValue;
  ask?: YahooRawValue;
  bidSize?: YahooRawValue;
  askSize?: YahooRawValue;
  marketCap?: YahooRawValue;
  fiftyTwoWeekLow?: YahooRawValue;
  fiftyTwoWeekHigh?: YahooRawValue;
  priceToSalesTrailing12Months?: YahooRawValue;
  fiftyDayAverage?: YahooRawValue;
  twoHundredDayAverage?: YahooRawValue;
  trailingAnnualDividendRate?: YahooRawValue;
  trailingAnnualDividendYield?: YahooRawValue;
  currency?: string;
  fromCurrency?: string | null;
  toCurrency?: string | null;
}
