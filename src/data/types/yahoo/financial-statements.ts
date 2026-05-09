/**
 * @fileoverview Yahoo Finance financial statement types.
 * Defines types for financial statement data from Yahoo Finance API.
 */

import type { YahooRawValue } from "./base";

export interface YahooFinancialStatementEntry {
  maxAge?: number;
  endDate?: YahooRawValue<string> | { fmt?: string; raw?: number };

  totalRevenue?: YahooRawValue;
  costOfRevenue?: YahooRawValue;
  grossProfit?: YahooRawValue;
  totalOperatingExpenses?: YahooRawValue;
  operatingIncome?: YahooRawValue;
  interestExpense?: YahooRawValue;
  netIncome?: YahooRawValue;

  totalAssets?: YahooRawValue;
  totalCurrentAssets?: YahooRawValue;
  cash?: YahooRawValue;
  totalLiab?: YahooRawValue;
  totalCurrentLiabilities?: YahooRawValue;
  totalDebt?: YahooRawValue;
  shortLongTermDebt?: YahooRawValue;
  longTermDebt?: YahooRawValue;
  totalStockholderEquity?: YahooRawValue;

  totalCashFromOperatingActivities?: YahooRawValue;
  capitalExpenditures?: YahooRawValue;
  currency?: string;
}

export interface YahooIncomeStatementHistory {
  incomeStatementHistory?: YahooFinancialStatementEntry[];
  maxAge?: number;
}

export interface YahooBalanceSheetHistory {
  balanceSheetStatements?: YahooFinancialStatementEntry[];
  maxAge?: number;
}

export interface YahooCashflowStatementHistory {
  cashflowStatements?: YahooFinancialStatementEntry[];
  maxAge?: number;
}

export interface YahooFinancialStatementsResult {
  incomeStatementHistory?: YahooIncomeStatementHistory;
  incomeStatementHistoryQuarterly?: YahooIncomeStatementHistory;
  balanceSheetHistory?: YahooBalanceSheetHistory;
  balanceSheetHistoryQuarterly?: YahooBalanceSheetHistory;
  cashflowStatementHistory?: YahooCashflowStatementHistory;
  cashflowStatementHistoryQuarterly?: YahooCashflowStatementHistory;
  financialData?: YahooFinancialDataModule;
}

export interface YahooFinancialDataModule {
  maxAge?: number;
  currentPrice?: YahooRawValue;
  targetHighPrice?: YahooRawValue;
  targetLowPrice?: YahooRawValue;
  targetMeanPrice?: YahooRawValue;
  targetMedianPrice?: YahooRawValue;
  recommendationMean?: YahooRawValue;
  recommendationKey?: string;
  numberOfAnalystOpinions?: YahooRawValue;
  totalCash?: YahooRawValue;
  totalCashPerShare?: YahooRawValue;
  ebitda?: YahooRawValue;
  totalDebt?: YahooRawValue;
  quickRatio?: YahooRawValue;
  currentRatio?: YahooRawValue;
  totalRevenue?: YahooRawValue;
  debtToEquity?: YahooRawValue;
  revenuePerShare?: YahooRawValue;
  returnOnAssets?: YahooRawValue;
  returnOnEquity?: YahooRawValue;
  grossProfits?: YahooRawValue;
  freeCashflow?: YahooRawValue;
  operatingCashflow?: YahooRawValue;
  earningsGrowth?: YahooRawValue;
  revenueGrowth?: YahooRawValue;
  grossMargins?: YahooRawValue;
  ebitdaMargins?: YahooRawValue;
  operatingMargins?: YahooRawValue;
  profitMargins?: YahooRawValue;
  financialCurrency?: string;
}
