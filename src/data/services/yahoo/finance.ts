/**
 * @fileoverview Yahoo Finance service.
 * Provides methods for fetching data from Yahoo Finance API with authentication.
 * Handles quote summaries, module fetching, and data transformation.
 */

import { getYahooAuth } from "../../clients/yahoo-auth";
import type { YahooQuoteSummaryResponse } from "../../types/yahoo";

export type YahooModule =
  | "assetProfile"
  | "balanceSheetHistory"
  | "balanceSheetHistoryQuarterly"
  | "calendarEvents"
  | "cashflowStatementHistory"
  | "cashflowStatementHistoryQuarterly"
  | "defaultKeyStatistics"
  | "earnings"
  | "earningsHistory"
  | "earningsTrend"
  | "financialData"
  | "fundOwnership"
  | "incomeStatementHistory"
  | "incomeStatementHistoryQuarterly"
  | "indexTrend"
  | "industryTrend"
  | "insiderHolders"
  | "insiderTransactions"
  | "institutionOwnership"
  | "majorDirectHolders"
  | "majorHoldersBreakdown"
  | "netSharePurchaseActivity"
  | "price"
  | "quoteType"
  | "recommendationTrend"
  | "secFilings"
  | "sectorTrend"
  | "summaryDetail"
  | "summaryProfile"
  | "upgradeDowngradeHistory";

export class YahooFinanceService {
  private yahooAuth = getYahooAuth();

  async fetchQuoteSummary<T = Record<string, unknown>>(
    symbol: string,
    modules: YahooModule | YahooModule[]
  ): Promise<T> {
    const modulesStr = Array.isArray(modules) ? modules.join(",") : modules;
    const url = `https://query1.finance.yahoo.com/v10/finance/quoteSummary/${symbol}?modules=${modulesStr}`;

    const response =
      await this.yahooAuth.get<YahooQuoteSummaryResponse<T>>(url);

    if (response.status !== 200) {
      throw new Error(`Failed to fetch data: HTTP ${response.status}`);
    }

    const result = response.data?.quoteSummary?.result?.[0];

    if (!result) {
      throw new Error(
        `No data returned from Yahoo Finance for symbol ${symbol}`
      );
    }

    return result;
  }

  async fetchModules<T = Record<string, unknown>>(
    symbol: string,
    modules: YahooModule[]
  ): Promise<T> {
    return this.fetchQuoteSummary<T>(symbol, modules);
  }

  async fetchModule<T = unknown>(
    symbol: string,
    module: YahooModule
  ): Promise<T> {
    const result = await this.fetchQuoteSummary<Record<string, unknown>>(
      symbol,
      module
    );

    const moduleData = result[module];
    if (!moduleData) {
      throw new Error(
        `Module '${module}' not found in response for symbol ${symbol}`
      );
    }

    return moduleData as T;
  }
}

export const yahooFinanceService = new YahooFinanceService();

export { getAnalystRatings } from "./analyst";
export type {
  AnalystRatingsResult,
  UpgradeDowngradeEntry,
  RecommendationTrendEntry,
} from "./analyst";

export { getInstitutionalOwnership } from "./ownership";
export type {
  InstitutionalOwnershipResult,
  InstitutionalHolder,
  InsiderHolder,
} from "./ownership";

export { getInsiderActivity } from "./insider";
export type { InsiderActivityResult, InsiderTransaction } from "./insider";

export { searchSymbol, getNews } from "./search";
export type {
  SymbolSearchResult,
  SymbolSearchItem,
  YahooNewsResult,
  YahooNewsArticle,
} from "./search";
