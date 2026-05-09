/**
 * @fileoverview Commodities data service.
 * Fetches and processes commodity futures data.
 * Provides technical analysis and risk appetite metrics.
 */

import { getYahooAuth } from "@data/clients/yahoo-auth";
import {
  closestPriorClose,
  calculateVolumeMetrics,
  sortBarsAsc,
  round2,
  COMMODITY_LOOKBACK_DAYS,
  LOOKBACK_1W,
  LOOKBACK_1M,
  SLACK_1W,
  SLACK_1M,
  calculateVolatility,
} from "@data/utils";
import type { Bar, CommodityCurrencyResult, CommodityData } from "@data/types";
import { VIX_THRESHOLDS } from "@data/config/technical-analysis";
import { createServiceLogger } from "@data/utils/logger";
import {
  COMMODITY_CONFIG,
  VIX_SYMBOL,
  STALE_DATA_THRESHOLD_MINUTES,
} from "./config";
import type {
  YahooChartResponse,
  YahooQuoteResponse,
  ChartData,
  SignalData,
} from "./types";
import {
  classifyTrend,
  checkDataStaleness,
  calculateMarketSignals,
} from "./signals";

const log = createServiceLogger("CommodityService");

export class CommodityService {
  private yahooAuth = getYahooAuth();

  private async fetchYahooChart(
    symbol: string,
    startDate: Date,
    endDate: Date
  ): Promise<ChartData | null> {
    try {
      const period1 = Math.floor(startDate.getTime() / 1000).toString();
      const period2 = Math.floor(endDate.getTime() / 1000).toString();

      const response = await this.yahooAuth.get<YahooChartResponse>(
        `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}`,
        { period1, period2, interval: "1d" }
      );

      if (response.data?.chart?.error) {
        throw new Error(
          response.data.chart.error.description || "Chart API error"
        );
      }

      const result = response.data?.chart?.result?.[0];
      if (!result?.timestamp || !result?.indicators?.quote?.[0]) {
        return null;
      }

      const timestamps = result.timestamp;
      const quote = result.indicators.quote[0];
      const opens = quote.open || [];
      const highs = quote.high || [];
      const lows = quote.low || [];
      const closes = quote.close || [];
      const volumes = quote.volume || [];

      const bars: Bar[] = timestamps
        .map((ts, i) => {
          const close = closes[i];
          const open = opens[i];
          const high = highs[i];
          const low = lows[i];
          const volume = volumes[i];

          if (close === null || close === undefined) return null;

          return {
            t: new Date(ts * 1000).toISOString(),
            o: open ?? close,
            h: high ?? close,
            l: low ?? close,
            c: close,
            v: volume ?? 0,
          };
        })
        .filter((bar): bar is Bar => bar !== null);

      const lastBar = bars[bars.length - 1];
      const currentPrice =
        result.meta?.regularMarketPrice ?? lastBar?.c ?? null;
      const lastTimestamp = lastBar?.t ?? null;

      return { bars, currentPrice, lastTimestamp };
    } catch (error) {
      log.error(`Error fetching Yahoo chart for ${symbol}`, error, { symbol });
      return null;
    }
  }

  private async fetchYahooQuote(symbol: string): Promise<{
    price: number | null;
    timestamp: number | null;
  }> {
    try {
      const response = await this.yahooAuth.get<YahooQuoteResponse>(
        "https://query1.finance.yahoo.com/v7/finance/quote",
        { symbols: symbol }
      );

      const quote = response.data?.quoteResponse?.result?.[0];
      return {
        price: quote?.regularMarketPrice ?? null,
        timestamp: quote?.regularMarketTime ?? null,
      };
    } catch (error) {
      log.error(`Error fetching Yahoo quote for ${symbol}`, error, { symbol });
      return { price: null, timestamp: null };
    }
  }

  async getCommodityCurrencyData(): Promise<CommodityCurrencyResult> {
    const results: CommodityCurrencyResult = {
      timestamp: new Date().toISOString(),
      commodities: {},
      currencies: {},
      market_signals: {
        risk_appetite: "moderate",
        risk_appetite_confidence: 0,
        inflation_expectations: "stable",
        inflation_confidence: 0,
        growth_outlook: "neutral",
        growth_confidence: 0,
        vix_level: null,
        vix_interpretation: undefined,
      },
      warnings: [],
    };

    const now = new Date();
    const startDate = new Date(now);
    startDate.setDate(startDate.getDate() - COMMODITY_LOOKBACK_DAYS);

    // Fetch VIX from Yahoo Finance
    let vixLevel: number | null = null;
    let vixInterpretation: string | undefined;

    try {
      const vixQuote = await this.fetchYahooQuote(VIX_SYMBOL);
      if (vixQuote.price !== null) {
        vixLevel = round2(vixQuote.price) ?? null;
        if (vixLevel !== null) {
          if (vixLevel >= VIX_THRESHOLDS.HIGH_FEAR)
            vixInterpretation = "high_fear";
          else if (vixLevel >= VIX_THRESHOLDS.ELEVATED_UNCERTAINTY)
            vixInterpretation = "elevated_uncertainty";
          else if (vixLevel >= VIX_THRESHOLDS.MODERATE)
            vixInterpretation = "moderate";
          else vixInterpretation = "low_complacency";
        }
      }
    } catch (error) {
      results.warnings.push("Failed to fetch VIX data");
    }

    results.market_signals.vix_level = vixLevel;
    results.market_signals.vix_interpretation = vixInterpretation;

    const signalData: Record<string, SignalData> = {};

    let successfulFetches = 0;
    let staleDataCount = 0;

    for (const config of COMMODITY_CONFIG) {
      const { symbol, category, key, name } = config;

      try {
        const chartData = await this.fetchYahooChart(symbol, startDate, now);

        if (!chartData || !chartData.bars || chartData.bars.length === 0) {
          results[category === "commodities" ? "commodities" : "currencies"][
            key
          ] = {
            symbol,
            name,
            error: "No data available from Yahoo Finance",
          };
          continue;
        }

        const { bars, currentPrice, lastTimestamp } = chartData;
        if (!currentPrice || !lastTimestamp) {
          results[category === "commodities" ? "commodities" : "currencies"][
            key
          ] = {
            symbol,
            name,
            error: "Missing price or timestamp data",
          };
          continue;
        }

        successfulFetches++;

        const sortedBarsAsc = sortBarsAsc(bars);
        const lastSortedBar = sortedBarsAsc[sortedBarsAsc.length - 1];
        if (!lastSortedBar) {
          results[category === "commodities" ? "commodities" : "currencies"][
            key
          ] = {
            symbol,
            name,
            error: "No bars available after sorting",
          };
          continue;
        }
        const anchorTs = new Date(lastSortedBar.t).getTime();

        const price1WeekAgo =
          closestPriorClose(sortedBarsAsc, LOOKBACK_1W, SLACK_1W, anchorTs)
            .close ?? currentPrice;
        const price1MonthAgo =
          closestPriorClose(sortedBarsAsc, LOOKBACK_1M, SLACK_1M, anchorTs)
            .close ?? currentPrice;

        const change1W = currentPrice - price1WeekAgo;
        const change1WPct = (change1W / price1WeekAgo) * 100;
        const change1M = currentPrice - price1MonthAgo;
        const change1MPct = (change1M / price1MonthAgo) * 100;

        const volatility = calculateVolatility(sortedBarsAsc);
        const { trend, strength } = classifyTrend(change1WPct, volatility);
        const dataQuality = checkDataStaleness(
          lastTimestamp,
          STALE_DATA_THRESHOLD_MINUTES
        );
        if (dataQuality.is_stale) {
          staleDataCount++;
          results.warnings.push(
            `${name}: Data is ${dataQuality.staleness_minutes} minutes old (last update: ${dataQuality.last_update})`
          );
        }

        const volumeData = calculateVolumeMetrics(sortedBarsAsc);

        signalData[key] = {
          change1WPct,
          change1MPct,
          trend,
          strength,
          volatility,
        };

        const dataObj: CommodityData = {
          symbol,
          name,
          [category === "currencies" ? "value" : "price"]:
            round2(currentPrice) ?? 0,
          change_1w: round2(change1W) ?? 0,
          change_1w_pct: round2(change1WPct) ?? 0,
          change_1m: round2(change1M) ?? 0,
          change_1m_pct: round2(change1MPct) ?? 0,
          trend,
          trend_strength: strength,
          volatility_20d: volatility
            ? (round2(volatility) ?? undefined)
            : undefined,
          volume: volumeData.volume,
          avg_volume_20d: volumeData.avg_volume_20d,
          data_quality: dataQuality,
        };

        if (category === "commodities") {
          results.commodities[key] = dataObj;
        } else {
          results.currencies[key] = dataObj;
        }
      } catch (error) {
        const errorMsg =
          error instanceof Error ? error.message : "Unknown error";
        results[category === "commodities" ? "commodities" : "currencies"][
          key
        ] = {
          symbol,
          name,
          error: errorMsg,
        };
      }
    }

    calculateMarketSignals(
      results,
      signalData,
      successfulFetches,
      staleDataCount
    );

    return results;
  }
}

export const commodityService = new CommodityService();
