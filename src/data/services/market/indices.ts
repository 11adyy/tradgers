/**
 * @fileoverview Market indices data service.
 * Fetches major market indices (SPY, QQQ, DIA, IWM, VIX).
 * Provides index performance and technical metrics.
 */

import { getYahooAuth } from "../../clients/yahoo-auth";
import {
  calculateReturns,
  calculateVolumeMetrics,
  closestPriorClose,
  round2,
  LOOKBACK_MONTHS,
  LOOKBACK_1D,
  LOOKBACK_1W,
  LOOKBACK_1M,
  SLACK_1D,
  SLACK_1W,
  SLACK_1M,
} from "../../utils";
import { fetchSymbolData } from "../stock/fetch-symbol-data";
import type { MarketIndicesResult, IndexData, VixData } from "../../types";

interface YahooQuoteResponse {
  quoteResponse?: {
    result?: Array<{
      regularMarketPrice?: number;
      regularMarketTime?: number;
    }>;
  };
}

interface YahooChartResponse {
  chart?: {
    result?: Array<{
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          close?: (number | null)[];
        }>;
      };
      meta?: {
        regularMarketTime?: number;
      };
    }>;
  };
}

async function fetchVixQuote(
  warnings: string[]
): Promise<{ price: number; timestamp: number } | null> {
  try {
    const yahooAuth = getYahooAuth();
    const response = await yahooAuth.get<YahooQuoteResponse>(
      "https://query1.finance.yahoo.com/v7/finance/quote",
      { symbols: "^VIX" }
    );
    const result = response.data?.quoteResponse?.result?.[0];
    const price = result?.regularMarketPrice;
    const timestamp = result?.regularMarketTime;

    if (price === undefined || timestamp === undefined) {
      return null;
    }

    return { price, timestamp };
  } catch {
    warnings.push("Failed to fetch VIX quote");
    return null;
  }
}

async function fetchVixChart(
  startDate: Date,
  endDate: Date,
  warnings: string[]
): Promise<{
  bars: Array<{ date: Date; close: number }>;
  lastUpdate: number | null;
} | null> {
  try {
    const yahooAuth = getYahooAuth();
    const period1 = Math.floor(startDate.getTime() / 1000).toString();
    const period2 = Math.floor(endDate.getTime() / 1000).toString();

    const response = await yahooAuth.get<YahooChartResponse>(
      "https://query1.finance.yahoo.com/v8/finance/chart/%5EVIX",
      { period1, period2, interval: "1d" }
    );

    const result = response.data?.chart?.result?.[0];
    if (!result?.timestamp || !result?.indicators?.quote?.[0]?.close) {
      return null;
    }

    const timestamps = result.timestamp;
    const closes = result.indicators.quote[0].close;
    const lastUpdate = result.meta?.regularMarketTime || null;

    const bars = timestamps
      .map((ts, i) => ({
        date: new Date(ts * 1000),
        close: closes[i] ?? 0,
      }))
      .filter(bar => bar.close > 0);

    return { bars, lastUpdate };
  } catch {
    warnings.push("Failed to fetch VIX historical data");
    return null;
  }
}

function calculatePercentile(value: number, dataset: number[]): number {
  if (dataset.length === 0) return 50; // Default to median
  const sorted = [...dataset].sort((a, b) => a - b);
  const belowCount = sorted.filter(v => v < value).length;
  return Math.round((belowCount / sorted.length) * 100);
}

const INDEX_CONFIG = [
  { symbol: "SPY", name: "S&P 500 ETF" },
  { symbol: "QQQ", name: "NASDAQ-100 ETF" },
  { symbol: "IWM", name: "Russell 2000 ETF" },
];

export class MarketIndicesService {
  async getMarketIndices(): Promise<MarketIndicesResult> {
    const warnings: string[] = [];
    const results: MarketIndicesResult = {
      timestamp: new Date().toISOString(),
      indices: {},
      relative_performance: {
        leader_1w: "N/A",
        laggard_1w: "N/A",
        nasdaq_vs_sp500: null,
        smallcap_vs_largecap: null,
      },
      warnings,
    };

    const now = new Date();
    const startDate = new Date(now);
    startDate.setMonth(startDate.getMonth() - LOOKBACK_MONTHS);
    const startDateStr =
      startDate.toISOString().split("T")[0] ??
      startDate.toISOString().slice(0, 10);

    const allSymbols = INDEX_CONFIG.map(idx => idx.symbol);

    const allData = await fetchSymbolData(allSymbols, startDateStr, warnings);

    const vixQuote = await fetchVixQuote(warnings);
    const vixHistorical = await fetchVixChart(startDate, now, warnings);
    const changes: Record<
      string,
      { change_1w: number | null; symbol: string }
    > = {};

    for (const index of INDEX_CONFIG) {
      const data = allData.find(d => d.symbol === index.symbol);
      if (!data || data.bars.length === 0) {
        warnings.push(`${index.symbol} has no historical data; skipping.`);
        continue;
      }

      const latest = data.bars[data.bars.length - 1];
      if (!latest) {
        warnings.push(`${index.symbol} has no latest bar; skipping.`);
        continue;
      }
      const anchorTs = new Date(latest.t).getTime();

      const returns = calculateReturns(
        data.bars,
        anchorTs,
        index.symbol,
        warnings,
        { include1d: true }
      );
      const volumeData = calculateVolumeMetrics(data.bars);

      const latestVolume =
        data.quote?.regularMarketVolume ??
        data.quote?.volume ??
        volumeData.volume;

      changes[index.symbol] = {
        change_1w: returns.change_1w_pct,
        symbol: index.symbol,
      };

      results.indices[index.symbol] = {
        name: index.name,
        price:
          round2(returns.currentClose ?? data.quote?.regularMarketPrice ?? 0) ??
          0,
        change_1d: round2(returns.change_1d ?? null),
        change_1d_pct: round2(returns.change_1d_pct ?? null),
        change_1w: round2(returns.change_1w),
        change_1w_pct: round2(returns.change_1w_pct),
        change_1m: round2(returns.change_1m),
        change_1m_pct: round2(returns.change_1m_pct),
        change_ytd: round2(returns.change_ytd),
        change_ytd_pct: round2(returns.change_ytd_pct),
        volume: Math.round(latestVolume ?? 0),
        avg_volume_20d: volumeData.avg_volume_20d,
        last_update: latest.t,
      } as IndexData;
    }

    if (vixQuote && vixHistorical && vixHistorical.bars.length > 0) {
      const currentVixLevel = vixQuote.price;
      const sortedVixBars = vixHistorical.bars.sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
      );

      const firstVixBar = sortedVixBars[0];
      const anchorTs = firstVixBar
        ? new Date(firstVixBar.date).getTime()
        : Date.now();
      const vixBars = sortedVixBars.map(v => ({
        t: v.date.toISOString(),
        o: v.close,
        h: v.close,
        l: v.close,
        c: v.close,
        v: 0,
      }));

      const vix1DayAgo =
        closestPriorClose(vixBars, LOOKBACK_1D, SLACK_1D, anchorTs).close ??
        currentVixLevel;
      const vix1WeekAgo =
        closestPriorClose(vixBars, LOOKBACK_1W, SLACK_1W, anchorTs).close ??
        currentVixLevel;
      const vix1MonthAgo =
        closestPriorClose(vixBars, LOOKBACK_1M, SLACK_1M, anchorTs).close ??
        currentVixLevel;

      const vixChange1D = currentVixLevel - vix1DayAgo;
      const vixChange1W = currentVixLevel - vix1WeekAgo;
      const vixChange1M = currentVixLevel - vix1MonthAgo;

      const vixChange1DPct =
        vix1DayAgo !== 0 ? (vixChange1D / vix1DayAgo) * 100 : 0;
      const vixChange1WPct =
        vix1WeekAgo !== 0 ? (vixChange1W / vix1WeekAgo) * 100 : 0;
      const vixChange1MPct =
        vix1MonthAgo !== 0 ? (vixChange1M / vix1MonthAgo) * 100 : 0;

      const last30DaysBars = sortedVixBars.slice(0, 30);
      const last90DaysBars = sortedVixBars.slice(0, 90);

      const percentile30d =
        last30DaysBars.length >= 20
          ? calculatePercentile(
              currentVixLevel,
              last30DaysBars.map(b => b.close)
            )
          : null;

      const percentile90d =
        last90DaysBars.length >= 60
          ? calculatePercentile(
              currentVixLevel,
              last90DaysBars.map(b => b.close)
            )
          : null;

      results.indices["VIX"] = {
        name: "CBOE Volatility Index",
        level: round2(currentVixLevel) ?? 0,
        change_1d: round2(vixChange1D) ?? 0,
        change_1d_pct: round2(vixChange1DPct) ?? 0,
        change_1w: round2(vixChange1W) ?? 0,
        change_1w_pct: round2(vixChange1WPct) ?? 0,
        change_1m: round2(vixChange1M) ?? 0,
        change_1m_pct: round2(vixChange1MPct) ?? 0,
        percentile_30d: percentile30d,
        percentile_90d: percentile90d,
        last_update: new Date(vixQuote.timestamp * 1000).toISOString(),
      } as VixData;
    }

    const etfs = ["SPY", "QQQ", "IWM"];
    const etfChanges = etfs
      .map(s => ({ symbol: s, change: changes[s]?.change_1w ?? null }))
      .filter(entry => entry.change !== null && Number.isFinite(entry.change))
      .sort((a, b) => (b.change as number) - (a.change as number));

    const spyChange = changes["SPY"]?.change_1w ?? null;
    const qqqChange = changes["QQQ"]?.change_1w ?? null;
    const iwmChange = changes["IWM"]?.change_1w ?? null;

    const leader = etfChanges[0];
    const laggard = etfChanges[etfChanges.length - 1];

    results.relative_performance = {
      leader_1w: leader?.symbol || "N/A",
      laggard_1w: laggard?.symbol || "N/A",
      leader_1w_return: leader?.change ?? null,
      laggard_1w_return: laggard?.change ?? null,
      spread_1w:
        leader && laggard
          ? round2((leader.change as number) - (laggard.change as number))
          : null,
      nasdaq_vs_sp500:
        spyChange !== null && qqqChange !== null
          ? round2(qqqChange - spyChange)
          : null,
      smallcap_vs_largecap:
        spyChange !== null && iwmChange !== null
          ? round2(iwmChange - spyChange)
          : null,
    };

    return results;
  }
}

export const marketIndicesService = new MarketIndicesService();
