/**
 * @fileoverview Stock data service.
 * Fetches comprehensive stock data from Alpaca and Yahoo Finance.
 * Provides stock details, quotes, bars, and news data.
 */

import { alpacaClient } from "../../clients";
import { getYahooAuth } from "../../clients/yahoo-auth";
import type {
  StockDetailsResult,
  StockDetailsData,
  YahooStockDetailsResult,
} from "../../types/results";
import type {
  YahooQuoteSummaryResponse,
  YahooPriceModule,
  YahooSummaryDetailModule,
} from "../../types/yahoo";
import { batchProcessSymbols } from "../../utils/batch-processor";
import { createServiceLogger } from "../../utils/logger";

const log = createServiceLogger("StockDataService");

export interface FilteredNewsArticle {
  headline: string;
  created_at: string;
  symbols: string[];
  source: string;
  summary: string;
}

export interface SymbolNews {
  symbol: string;
  articles: FilteredNewsArticle[];
}

export type StockNewsResult = SymbolNews[];

export { synthesizeBidAsk } from "./quote-synth";

export class StockDataService {
  private async fetchSingleStockDetails(
    symbol: string
  ): Promise<StockDetailsData> {
    const alpacaPromise = Promise.all([
      alpacaClient.getLatestQuote(symbol).catch(error => {
        log.error(`Failed to fetch quote for ${symbol}`, error, { symbol });
        return null;
      }),
      alpacaClient
        .getBars(symbol, "1Day", 2)
        .then(r => r.bars)
        .catch(error => {
          log.error(`Failed to fetch bars for ${symbol}`, error, { symbol });
          return null;
        }),
    ]);

    const yahooPromise = (async () => {
      try {
        const yahooAuth = getYahooAuth();
        const url = `https://query1.finance.yahoo.com/v10/finance/quoteSummary/${symbol}?modules=price,summaryDetail`;
        const response =
          await yahooAuth.get<
            YahooQuoteSummaryResponse<YahooStockDetailsResult>
          >(url);
        if (response.status === 200) {
          return response.data?.quoteSummary?.result?.[0] || null;
        }
        return null;
      } catch (error) {
        log.error(`Failed to fetch Yahoo data for ${symbol}`, error, {
          symbol,
        });
        return null;
      }
    })();

    const [[alpacaQuote, alpacaBars], yahooData] = await Promise.all([
      alpacaPromise,
      yahooPromise,
    ]);

    if (!alpacaQuote && !alpacaBars && !yahooData) {
      throw new Error(`Unable to fetch data for symbol ${symbol}`);
    }

    let currentPrice = 0;
    let open = 0;
    let high = 0;
    let low = 0;
    let volume = 0;
    let prevClose = 0;

    const priceModule: YahooPriceModule | undefined = yahooData?.price;

    if (alpacaBars && alpacaBars.length > 0) {
      const latest = alpacaBars[alpacaBars.length - 1];
      if (latest) {
        currentPrice = latest.c;
        open = latest.o;
        high = latest.h;
        low = latest.l;
        volume = latest.v;
        if (alpacaBars.length >= 2) {
          const secondToLast = alpacaBars[alpacaBars.length - 2];
          prevClose =
            secondToLast?.c ??
            priceModule?.regularMarketPreviousClose?.raw ??
            currentPrice;
        } else {
          prevClose =
            priceModule?.regularMarketPreviousClose?.raw ?? currentPrice;
        }
      }
    } else if (priceModule) {
      currentPrice = priceModule.regularMarketPrice?.raw ?? 0;
      open = priceModule.regularMarketOpen?.raw ?? 0;
      high = priceModule.regularMarketDayHigh?.raw ?? 0;
      low = priceModule.regularMarketDayLow?.raw ?? 0;
      volume = priceModule.regularMarketVolume?.raw ?? 0;
      prevClose = priceModule.regularMarketPreviousClose?.raw ?? 0;
    }

    let bid = 0;
    let ask = 0;
    if (alpacaQuote) {
      bid = alpacaQuote.bp ?? currentPrice * 0.999;
      ask = alpacaQuote.ap ?? currentPrice * 1.001;
    } else {
      bid = currentPrice * 0.999;
      ask = currentPrice * 1.001;
    }

    const priceChange = currentPrice - prevClose;
    const priceChangePct = prevClose ? (priceChange / prevClose) * 100 : 0;

    const summaryModule: YahooSummaryDetailModule | undefined =
      yahooData?.summaryDetail;

    const stockData: StockDetailsData = {
      symbol,
      name: priceModule?.longName ?? symbol,
      current_price: currentPrice,
      bid: bid,
      ask: ask,
      price_change_1d: priceChange,
      price_change_1d_pct: priceChangePct,
      volume: volume,
      avg_volume: summaryModule?.averageVolume?.raw,
      market_cap: summaryModule?.marketCap?.raw,
      pe_ratio: summaryModule?.trailingPE?.raw,
      week_52_high: summaryModule?.fiftyTwoWeekHigh?.raw ?? high,
      week_52_low: summaryModule?.fiftyTwoWeekLow?.raw ?? low,
      previous_close: prevClose,
      open: open,
      high: high,
      low: low,
    };

    return stockData;
  }

  async getStockDetails(symbols: string[]): Promise<StockDetailsResult[]> {
    return batchProcessSymbols(symbols, async symbol => {
      return await this.fetchSingleStockDetails(symbol);
    });
  }

  async getStockNews(
    symbols: string[],
    limit: number = 10,
    daysBack: number = 7
  ): Promise<StockNewsResult> {
    const results: SymbolNews[] = [];

    for (const rawSymbol of symbols) {
      const symbol = rawSymbol.toUpperCase();
      const rawArticles = await alpacaClient.getStockNews(
        [symbol],
        limit,
        daysBack
      );
      const articles: FilteredNewsArticle[] = rawArticles.map(article => ({
        headline: article.headline,
        created_at: article.created_at,
        symbols: article.symbols,
        source: article.source,
        summary: article.summary,
      }));
      results.push({ symbol, articles });
    }

    return results;
  }
}

export const stockDataService = new StockDataService();
