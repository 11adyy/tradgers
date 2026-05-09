/**
 * @fileoverview Yahoo Finance API client wrapper.
 * Provides access to Yahoo Finance data using the yahoo-finance2 library.
 * Acts as a thin wrapper around the third-party library.
 */

import YahooFinance from "yahoo-finance2";

export const yahooFinance = new YahooFinance({
  suppressNotices: ["yahooSurvey"],
});
