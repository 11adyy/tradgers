/**
 * @fileoverview Result type definitions for domain operations.
 * Defines success and error result types used throughout the application.
 */

import type { YahooAssetProfileModule } from "./yahoo/company-profile";
import type { YahooPriceModule } from "./yahoo/price";
import type { YahooSummaryDetailModule } from "./yahoo/summary";
import type { YahooDefaultKeyStatisticsModule } from "./yahoo/key-statistics";

export interface EarningsPattern {
  total_quarters: number;
  beats: number;
  misses: number;
  inline: number;
  unknown: number;
  beats_last_4: number;
  misses_last_4: number;
  average_surprise_percent: number | null;
  consecutive_beats: number;
  consecutive_misses: number;
  trend:
    | "consistent_beater"
    | "consistent_misser"
    | "generally_beating"
    | "generally_missing"
    | "mixed";
}

export interface QuarterlyEarnings {
  quarter_end_date: string;
  eps_estimate: number | null;
  eps_actual: number | null;
  eps_difference: number | null;
  surprise_percent: number | null;
  beat_or_miss: "beat" | "miss" | "inline" | "unknown";
}

export interface EarningsResultSuccess {
  symbol: string;
  source: "yahoo";
  success: true;
  next_earnings_date?: string;
  is_confirmed?: boolean;
  confidence?:
    | "forward_guidance"
    | "forward_window"
    | "price_timestamp"
    | "historical_fallback";
  note?: string;
  earnings_pattern?: EarningsPattern | null;
  earnings_history?: QuarterlyEarnings[];
}

export interface EarningsResultError {
  symbol: string;
  success: false;
  error: string;
  available_fields?: {
    has_nextEarningsDate: boolean;
    has_earningsDate: boolean;
    has_price_timestamp: boolean;
    has_history: boolean;
  };
}

export type EarningsResult = EarningsResultSuccess | EarningsResultError;

export interface StockDetailsData {
  symbol: string;
  name: string;
  current_price: number;
  bid: number;
  ask: number;
  price_change_1d: number;
  price_change_1d_pct: number;
  volume: number;
  avg_volume?: number;
  market_cap?: number;
  pe_ratio?: number;
  week_52_high: number;
  week_52_low: number;
  previous_close: number;
  open: number;
  high: number;
  low: number;
}

export interface StockDetailsResultSuccess {
  symbol: string;
  success: true;
  data: StockDetailsData;
}

export interface StockDetailsResultError {
  symbol: string;
  success: false;
  error: string;
}

export type StockDetailsResult =
  | StockDetailsResultSuccess
  | StockDetailsResultError;

export interface CompanyProfileResultSuccess {
  symbol: string;
  success: true;
  data: YahooAssetProfileModule;
}

export interface CompanyProfileResultError {
  symbol: string;
  success: false;
  error: string;
}

export type CompanyProfileResult =
  | CompanyProfileResultSuccess
  | CompanyProfileResultError;

export interface AnnualReport {
  fiscal_year: string;
  fiscal_date_ending: string;
  total_revenue?: number;
  cost_of_revenue?: number;
  gross_profit?: number;
  operating_expenses?: number;
  operating_income?: number;
  interest_expense?: number;
  net_income?: number;
  total_assets?: number;
  total_current_assets?: number;
  cash_and_equivalents?: number;
  total_liabilities?: number;
  total_current_liabilities?: number;
  total_debt?: number;
  stockholders_equity?: number;
  operating_cash_flow?: number;
  capital_expenditures?: number;
  free_cash_flow?: number;
  gross_margin?: number;
  operating_margin?: number;
  net_margin?: number;
  roe?: number;
  roa?: number;
  debt_to_equity?: number;
}

export interface QuarterlyReport {
  fiscal_quarter: string;
  fiscal_date_ending: string;
  total_revenue?: number;
  gross_profit?: number;
  operating_income?: number;
  net_income?: number;
  gross_margin?: number;
  operating_margin?: number;
  net_margin?: number;
  operating_cash_flow?: number;
  capital_expenditures?: number;
  free_cash_flow?: number;
  total_assets?: number;
  total_liabilities?: number;
  stockholders_equity?: number;
  total_debt?: number;
  cash_and_equivalents?: number;
}

export interface FinancialSummary {
  quarters_analyzed: number;
  years_analyzed: number;
  cash_flow_positive: boolean;
  revenue_growth_1y?: number;
  earnings_growth_1y?: number;
}

export interface FinancialStatementsData {
  symbol: string;
  currency: string;
  annual_reports: AnnualReport[];
  quarterly_reports: QuarterlyReport[];
  summary: FinancialSummary;
}

export interface FinancialStatementsResultSuccess {
  symbol: string;
  success: true;
  data: FinancialStatementsData;
}

export interface FinancialStatementsResultError {
  symbol: string;
  success: false;
  error: string;
}

export type FinancialStatementsResult =
  | FinancialStatementsResultSuccess
  | FinancialStatementsResultError;

export interface YahooStockDetailsResult {
  price?: YahooPriceModule;
  summaryDetail?: YahooSummaryDetailModule;
  defaultKeyStatistics?: YahooDefaultKeyStatisticsModule;
}

export interface YahooAssetProfileResult {
  assetProfile?: YahooAssetProfileModule;
}
