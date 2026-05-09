/**
 * @fileoverview Base types for Yahoo Finance API responses.
 * Provides fundamental type definitions used across the codebase.
 */

export interface YahooRawValue<T = number> {
  raw?: T;
  fmt?: string;
}

export interface YahooQuoteSummaryResponse<T> {
  quoteSummary?: {
    result?: T[];
    error?: {
      code: string;
      description: string;
    } | null;
  };
}
