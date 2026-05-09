/**
 * @fileoverview Yahoo Finance earnings-related types.
 * Defines types for earnings data from Yahoo Finance API.
 */

import type { YahooRawValue } from "./base";
import type { YahooPriceModule } from "./price";
import type { YahooSummaryDetailModule } from "./summary";
import type { YahooDefaultKeyStatisticsModule } from "./key-statistics";

export interface YahooEarningsEntry {
  earningsDate?: YahooRawValue[];
  epsActual?: YahooRawValue;
  epsEstimate?: YahooRawValue;
  epsDifference?: YahooRawValue;
  surprisePercent?: YahooRawValue;
  surprise?: YahooRawValue;
  quarter?: { fmt?: string; raw?: number };
}

export interface YahooCalendarEventsModule {
  maxAge?: number;
  earnings?: {
    earningsDate?: YahooRawValue[];
    nextEarningsDate?: YahooRawValue[];
    earningsAverage?: YahooRawValue;
    earningsLow?: YahooRawValue;
    earningsHigh?: YahooRawValue;
    revenueAverage?: YahooRawValue;
    revenueLow?: YahooRawValue;
    revenueHigh?: YahooRawValue;
  };
  exDividendDate?: YahooRawValue;
  dividendDate?: YahooRawValue;
}

export interface YahooEarningsHistoryModule {
  history?: YahooEarningsEntry[];
  maxAge?: number;
}

export interface YahooEarningsResult {
  calendarEvents?: YahooCalendarEventsModule;
  earningsHistory?: YahooEarningsHistoryModule;
  price?: YahooPriceModule;
  defaultKeyStatistics?: YahooDefaultKeyStatisticsModule;
  summaryDetail?: YahooSummaryDetailModule;
}
