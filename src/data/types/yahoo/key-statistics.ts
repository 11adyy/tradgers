/**
 * @fileoverview Yahoo Finance default key statistics module types.
 * Defines types for key statistical metrics from Yahoo Finance API.
 */

import type { YahooRawValue } from "./base";

export interface YahooDefaultKeyStatisticsModule {
  maxAge?: number;
  enterpriseValue?: YahooRawValue;
  forwardPE?: YahooRawValue;
  profitMargins?: YahooRawValue;
  floatShares?: YahooRawValue;
  sharesOutstanding?: YahooRawValue;
  sharesShort?: YahooRawValue;
  sharesShortPriorMonth?: YahooRawValue;
  sharesShortPreviousMonthDate?: YahooRawValue;
  dateShortInterest?: YahooRawValue;
  sharesPercentSharesOut?: YahooRawValue;
  heldPercentInsiders?: YahooRawValue;
  heldPercentInstitutions?: YahooRawValue;
  shortRatio?: YahooRawValue;
  shortPercentOfFloat?: YahooRawValue;
  beta?: YahooRawValue;
  impliedSharesOutstanding?: YahooRawValue;
  bookValue?: YahooRawValue;
  priceToBook?: YahooRawValue;
  lastFiscalYearEnd?: YahooRawValue;
  nextFiscalYearEnd?: YahooRawValue;
  mostRecentQuarter?: YahooRawValue;
  earningsQuarterlyGrowth?: YahooRawValue;
  netIncomeToCommon?: YahooRawValue;
  trailingEps?: YahooRawValue;
  forwardEps?: YahooRawValue;
  pegRatio?: YahooRawValue;
  lastSplitFactor?: string;
  lastSplitDate?: YahooRawValue;
  enterpriseToRevenue?: YahooRawValue;
  enterpriseToEbitda?: YahooRawValue;
  "52WeekChange"?: YahooRawValue;
  SandP52WeekChange?: YahooRawValue;
}
