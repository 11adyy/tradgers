/**
 * @fileoverview Analyst ratings and recommendations service.
 * Fetches analyst ratings, upgrades, downgrades, and recommendations from Yahoo Finance.
 * Provides trend analysis and overall analyst sentiment.
 */

import { yahooFinanceService } from "./finance";
import { ANALYST_GRADES } from "../../config/technical-analysis";

export interface UpgradeDowngradeEntry {
  epochGradeDate: number;
  firm: string;
  toGrade: string;
  fromGrade: string;
  action: string;
  priceTargetAction?: string;
  currentPriceTarget?: number;
  priorPriceTarget?: number;
}

export interface RecommendationTrendEntry {
  period: string;
  strongBuy: number;
  buy: number;
  hold: number;
  sell: number;
  strongSell: number;
}

export interface AnalystRatingsResult {
  symbol: string;
  current_price: number;
  consensus: {
    target_mean: number | null;
    target_high: number | null;
    target_low: number | null;
    num_analysts: number;
    upside_pct: number | null;
  };
  recent_activity: {
    date: string;
    firm: string;
    action: string;
    price_target_action?: string;
    price_target?: number;
    prior_price_target?: number;
  }[];
  recommendation_trend?: {
    period: string;
    strong_buy: number;
    buy: number;
    hold: number;
    sell: number;
    strong_sell: number;
  }[];
  firm_breakdown: {
    bullish: string[];
    neutral: string[];
    bearish: string[];
  };
}

export async function getAnalystRatings(
  symbol: string,
  limit: number = 20
): Promise<AnalystRatingsResult> {
  const normalizedSymbol = symbol.toUpperCase();

  const data = await yahooFinanceService.fetchQuoteSummary<{
    upgradeDowngradeHistory?: { history: UpgradeDowngradeEntry[] };
    recommendationTrend?: { trend: RecommendationTrendEntry[] };
    financialData?: {
      currentPrice?: { raw: number };
      targetMeanPrice?: { raw: number };
      targetHighPrice?: { raw: number };
      targetLowPrice?: { raw: number };
      numberOfAnalystOpinions?: { raw: number };
    };
  }>(normalizedSymbol, [
    "upgradeDowngradeHistory",
    "recommendationTrend",
    "financialData",
  ]);

  const history = data.upgradeDowngradeHistory?.history ?? [];
  const trends = data.recommendationTrend?.trend ?? [];
  const financial = data.financialData;

  const currentPrice = financial?.currentPrice?.raw ?? 0;
  const targetMean = financial?.targetMeanPrice?.raw ?? null;
  const targetHigh = financial?.targetHighPrice?.raw ?? null;
  const targetLow = financial?.targetLowPrice?.raw ?? null;
  const numAnalysts = financial?.numberOfAnalystOpinions?.raw ?? 0;

  const upsidePct =
    targetMean && currentPrice > 0
      ? Math.round(((targetMean - currentPrice) / currentPrice) * 10000) / 100
      : null;

  const recentActivity = history.slice(0, limit).map(entry => ({
    date:
      new Date(entry.epochGradeDate * 1000).toISOString().split("T")[0] ?? "",
    firm: entry.firm,
    action: entry.action,
    ...(entry.priceTargetAction && {
      price_target_action: entry.priceTargetAction,
    }),
    ...(entry.currentPriceTarget !== undefined && {
      price_target: entry.currentPriceTarget,
    }),
    ...(entry.priorPriceTarget !== undefined && {
      prior_price_target: entry.priorPriceTarget,
    }),
  }));

  const formattedTrends = trends.map(t => ({
    period: t.period,
    strong_buy: t.strongBuy,
    buy: t.buy,
    hold: t.hold,
    sell: t.sell,
    strong_sell: t.strongSell,
  }));

  const bullishGrades = new Set<string>(ANALYST_GRADES.BULLISH);
  const bearishGrades = new Set<string>(ANALYST_GRADES.BEARISH);

  const firmLatestRating = new Map<string, string>();
  for (const entry of history) {
    if (!firmLatestRating.has(entry.firm)) {
      firmLatestRating.set(entry.firm, entry.toGrade.toLowerCase());
    }
  }

  const bullish: string[] = [];
  const neutral: string[] = [];
  const bearish: string[] = [];

  firmLatestRating.forEach((grade, firm) => {
    if (bullishGrades.has(grade)) {
      bullish.push(firm);
    } else if (bearishGrades.has(grade)) {
      bearish.push(firm);
    } else {
      neutral.push(firm);
    }
  });

  return {
    symbol: normalizedSymbol,
    current_price: Math.round(currentPrice * 100) / 100,
    consensus: {
      target_mean: targetMean ? Math.round(targetMean * 100) / 100 : null,
      target_high: targetHigh ? Math.round(targetHigh * 100) / 100 : null,
      target_low: targetLow ? Math.round(targetLow * 100) / 100 : null,
      num_analysts: numAnalysts,
      upside_pct: upsidePct,
    },
    recent_activity: recentActivity,
    recommendation_trend:
      formattedTrends.length > 0 ? formattedTrends : undefined,
    firm_breakdown: { bullish, neutral, bearish },
  };
}
