/**
 * @fileoverview Yahoo Finance symbol search service.
 * Provides symbol search functionality for stocks and ETFs.
 * Searches by ticker or company name with detailed results.
 */

import { getYahooAuth } from "../../clients/yahoo-auth";

export interface SymbolSearchItem {
  symbol: string;
  name: string;
  type: string;
  exchange: string;
  exchange_display: string;
}

export interface SymbolSearchResult {
  query: string;
  count: number;
  results: SymbolSearchItem[];
}

export interface YahooNewsArticle {
  title: string;
  publisher: string;
  published_at: string;
  related_tickers: string[];
}

export interface YahooNewsResult {
  symbol: string;
  articles: YahooNewsArticle[];
}

interface YahooSearchQuote {
  symbol: string;
  shortname?: string;
  longname?: string;
  quoteType?: string;
  typeDisp?: string;
  exchange?: string;
  exchDisp?: string;
}

interface YahooSearchNews {
  uuid: string;
  title: string;
  publisher: string;
  link: string;
  providerPublishTime: number;
  relatedTickers?: string[];
  thumbnail?: {
    resolutions?: Array<{ url: string; width: number; height: number }>;
  };
}

export async function searchSymbol(
  query: string,
  quotesOnly: boolean = false
): Promise<SymbolSearchResult> {
  const yahooAuth = getYahooAuth();
  const url = "https://query1.finance.yahoo.com/v1/finance/search";

  const response = await yahooAuth.get<{
    quotes?: YahooSearchQuote[];
  }>(url, {
    q: query,
    quotesCount: "20",
    newsCount: "0",
  });

  if (response.status !== 200) {
    throw new Error(`Search failed: HTTP ${response.status}`);
  }

  let quotes = response.data?.quotes ?? [];

  if (quotesOnly) {
    quotes = quotes.filter(
      q => q.quoteType === "EQUITY" || q.typeDisp?.toLowerCase() === "equity"
    );
  }

  const results: SymbolSearchItem[] = quotes.map(q => ({
    symbol: q.symbol,
    name: q.shortname ?? q.longname ?? "Unknown",
    type: q.quoteType ?? q.typeDisp ?? "UNKNOWN",
    exchange: q.exchange ?? "N/A",
    exchange_display: q.exchDisp ?? q.exchange ?? "N/A",
  }));

  return {
    query,
    count: results.length,
    results,
  };
}

export async function getNews(
  symbol: string,
  limit: number = 10
): Promise<YahooNewsResult> {
  const yahooAuth = getYahooAuth();
  const normalizedSymbol = symbol.toUpperCase();
  const url = "https://query1.finance.yahoo.com/v1/finance/search";

  const response = await yahooAuth.get<{
    news?: YahooSearchNews[];
  }>(url, {
    q: normalizedSymbol,
    quotesCount: "0",
    newsCount: String(limit),
  });

  if (response.status !== 200) {
    throw new Error(`News fetch failed: HTTP ${response.status}`);
  }

  const news = response.data?.news ?? [];

  const articles: YahooNewsArticle[] = news.map(article => ({
    title: article.title,
    publisher: article.publisher,
    published_at: new Date(article.providerPublishTime * 1000).toISOString(),
    related_tickers: article.relatedTickers ?? [],
  }));

  return {
    symbol: normalizedSymbol,
    articles,
  };
}
