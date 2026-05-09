/**
 * @fileoverview Yahoo Finance services index.
 * Re-exports all Yahoo Finance-related services.
 * Provides single import point for analyst, ownership, insider, and search data.
 */

export {
  YahooFinanceService,
  yahooFinanceService,
  type YahooModule,
} from "./finance";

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
