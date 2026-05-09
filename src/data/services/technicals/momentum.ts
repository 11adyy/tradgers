/**
 * @fileoverview Stock momentum analysis service.
 * Calculates momentum metrics including returns, trend strength, and technical scores.
 * Compares stock performance against benchmarks (SPY, QQQ).
 */

import { alpacaClient } from "../../clients";
import type {
  Bar,
  StockMomentumResult,
  TimeframeReturns,
  MomentumStrength,
} from "../../types";
import { round2 } from "../../utils/indicators";
import {
  sortBarsByDate,
  createInsufficientDataResponse,
  findPriceAtOrBeforeDate,
  parseBarDate,
} from "../../utils/service";
import { getMomentumSignal } from "../../utils/signal";
import { SummaryBuilder } from "../../utils/summary";
import {
  TIMEFRAME_KEYS,
  type TimeframeKey,
} from "../../config/technical-analysis";
import { createServiceLogger } from "../../utils/logger";

const log = createServiceLogger("StockMomentumService");

interface BarData {
  symbol: Bar[];
  spy: Bar[];
  qqq: Bar[];
}

export class StockMomentumService {
  async getStockMomentum(symbol: string): Promise<StockMomentumResult> {
    const timestamp = new Date().toISOString();
    const upperSymbol = symbol.toUpperCase();

    try {
      const barData = await this.fetchAllBars(upperSymbol);

      if (barData.symbol.length < 5) {
        return createInsufficientDataResponse(
          upperSymbol,
          barData.symbol.length,
          5
        ) as StockMomentumResult;
      }

      const symbolBars = sortBarsByDate(barData.symbol);
      const spyBars = sortBarsByDate(barData.spy);
      const qqqBars = sortBarsByDate(barData.qqq);

      const lastSymbolBar = symbolBars[symbolBars.length - 1];
      if (!lastSymbolBar) {
        return createInsufficientDataResponse(
          upperSymbol,
          symbolBars.length,
          5
        ) as StockMomentumResult;
      }
      const currentPrice = lastSymbolBar.c;
      const symbolReturns = this.calculateReturns(symbolBars);
      const spyReturns = this.calculateReturns(spyBars);
      const qqqReturns = this.calculateReturns(qqqBars);

      const rsVsSpy = this.calculateRelativeStrength(
        symbolReturns,
        spyReturns,
        "SPY"
      );
      const rsVsQqq = this.calculateRelativeStrength(
        symbolReturns,
        qqqReturns,
        "QQQ"
      );

      const trendConsistency = this.calculateTrendConsistency(symbolReturns);
      const momentumClassification =
        this.calculateMomentumClassification(symbolReturns);

      const momentumScore = this.calculateMomentumScore(
        symbolReturns,
        rsVsSpy.outperformance_count,
        rsVsQqq.outperformance_count,
        trendConsistency
      );

      const momentumSignal = getMomentumSignal(momentumScore);
      const summary = this.generateSummary(
        momentumScore,
        momentumSignal,
        momentumClassification.overall,
        rsVsSpy.outperformance_count,
        rsVsQqq.outperformance_count,
        trendConsistency
      );

      return {
        symbol: upperSymbol,
        timestamp,
        current_price: round2(currentPrice),
        absolute_returns: symbolReturns,
        relative_strength_vs_spy: rsVsSpy,
        relative_strength_vs_qqq: rsVsQqq,
        momentum_classification: momentumClassification,
        momentum_score: round2(momentumScore),
        momentum_signal: momentumSignal,
        trend_consistency: trendConsistency,
        summary,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      log.error(`Error for ${upperSymbol}`, error, { symbol: upperSymbol });
      return { symbol: upperSymbol, error: message, timestamp };
    }
  }

  private async fetchAllBars(symbol: string): Promise<BarData> {
    const startDate = this.getStartDate(400);
    const [symbolResponse, spyResponse, qqqResponse] = await Promise.all([
      alpacaClient.getBars(symbol, "1Day", 400, startDate),
      alpacaClient.getBars("SPY", "1Day", 400, startDate),
      alpacaClient.getBars("QQQ", "1Day", 400, startDate),
    ]);
    return {
      symbol: symbolResponse.bars || [],
      spy: spyResponse.bars || [],
      qqq: qqqResponse.bars || [],
    };
  }

  private getStartDate(daysBack: number): string {
    const now = new Date();
    const startDate = new Date(now.getTime() - daysBack * 24 * 60 * 60 * 1000);
    return (
      startDate.toISOString().split("T")[0] ??
      startDate.toISOString().slice(0, 10)
    );
  }

  private calculateReturns(bars: Bar[]): TimeframeReturns {
    const returns: TimeframeReturns = {
      "1D": null,
      "5D": null,
      "1M": null,
      "3M": null,
      "6M": null,
      YTD: null,
      "1Y": null,
    };
    if (bars.length < 2) return returns;

    const currentBar = bars[bars.length - 1];
    if (!currentBar) return returns;
    const currentPrice = currentBar.c;
    const latestBarDate = parseBarDate(currentBar.t);

    if (bars.length >= 2) {
      const prevBar = bars[bars.length - 2];
      if (prevBar) {
        returns["1D"] = round2(((currentPrice - prevBar.c) / prevBar.c) * 100);
      }
    }

    const indexMap: Record<string, number> = {
      "5D": 5,
      "1M": 21,
      "3M": 63,
      "6M": 126,
      "1Y": 252,
    };
    for (const [key, offset] of Object.entries(indexMap)) {
      const idx = bars.length - 1 - offset;
      const bar = bars[idx];
      if (idx >= 0 && bar) {
        returns[key as TimeframeKey] = round2(
          ((currentPrice - bar.c) / bar.c) * 100
        );
      }
    }

    const lastDayPrevYear = new Date(
      latestBarDate.getFullYear() - 1,
      11,
      31,
      12,
      0,
      0
    );
    const priceYTD = findPriceAtOrBeforeDate(bars, lastDayPrevYear);
    if (priceYTD !== null) {
      returns["YTD"] = round2(((currentPrice - priceYTD) / priceYTD) * 100);
    }

    return returns;
  }

  private calculateRelativeStrength(
    stockReturns: TimeframeReturns,
    benchmarkReturns: TimeframeReturns,
    benchmarkName: string
  ): {
    "1D": number | null;
    "5D": number | null;
    "1M": number | null;
    "3M": number | null;
    "6M": number | null;
    YTD: number | null;
    "1Y": number | null;
    outperformance_count: number;
    interpretation: string;
  } {
    const rs: Record<TimeframeKey, number | null> = {
      "1D": null,
      "5D": null,
      "1M": null,
      "3M": null,
      "6M": null,
      YTD: null,
      "1Y": null,
    };
    let outperformanceCount = 0,
      validCount = 0;

    for (const key of TIMEFRAME_KEYS) {
      const stockReturn = stockReturns[key];
      const benchmarkReturn = benchmarkReturns[key];
      if (stockReturn !== null && benchmarkReturn !== null) {
        const relStrength = round2(stockReturn - benchmarkReturn);
        rs[key] = relStrength;
        validCount++;
        if (relStrength > 0) outperformanceCount++;
      }
    }

    let interpretation: string;
    if (validCount === 0)
      interpretation = `Insufficient data to compare vs ${benchmarkName}`;
    else if (outperformanceCount === validCount)
      interpretation = `Outperforming ${benchmarkName} across all timeframes`;
    else if (outperformanceCount >= validCount * 0.67)
      interpretation = `Strong relative strength vs ${benchmarkName}`;
    else if (outperformanceCount >= validCount * 0.33)
      interpretation = `Mixed relative performance vs ${benchmarkName}`;
    else interpretation = `Underperforming ${benchmarkName}`;

    return { ...rs, outperformance_count: outperformanceCount, interpretation };
  }

  private calculateTrendConsistency(returns: TimeframeReturns): {
    all_positive: boolean;
    accelerating: boolean;
    decelerating: boolean;
    interpretation: string;
  } {
    const values = TIMEFRAME_KEYS.map(k => returns[k]).filter(
      (v): v is number => v !== null
    );
    const allPositive = values.length > 0 && values.every(v => v > 0);

    const { "1M": r1M, "3M": r3M, "6M": r6M, "1Y": r1Y } = returns;
    let accelerating = false,
      decelerating = false;

    if (r1M !== null && r3M !== null && r6M !== null && r1Y !== null) {
      const monthlyRate1M = r1M;
      const monthlyRate3M = (Math.pow(1 + r3M / 100, 1 / 3) - 1) * 100;
      const monthlyRate6M = (Math.pow(1 + r6M / 100, 1 / 6) - 1) * 100;
      const monthlyRate1Y = (Math.pow(1 + r1Y / 100, 1 / 12) - 1) * 100;

      accelerating =
        monthlyRate1M > monthlyRate3M &&
        monthlyRate3M > monthlyRate6M &&
        monthlyRate6M > monthlyRate1Y;
      decelerating =
        monthlyRate1M < monthlyRate3M &&
        monthlyRate3M < monthlyRate6M &&
        monthlyRate6M < monthlyRate1Y;
    }

    let interpretation: string;
    if (allPositive && accelerating)
      interpretation = "Strong uptrend with accelerating momentum";
    else if (allPositive)
      interpretation = "Consistent positive returns across all timeframes";
    else if (accelerating)
      interpretation = "Momentum accelerating in recent periods";
    else if (decelerating)
      interpretation =
        "Momentum decelerating, longer-term stronger than short-term";
    else interpretation = "Mixed trend signals across timeframes";

    return {
      all_positive: allPositive,
      accelerating,
      decelerating,
      interpretation,
    };
  }

  private calculateMomentumClassification(returns: TimeframeReturns): {
    short_term: MomentumStrength;
    medium_term: MomentumStrength;
    long_term: MomentumStrength;
    overall: MomentumStrength;
    interpretation: string;
  } {
    const shortTermReturns = [
      returns["1D"],
      returns["5D"],
      returns["1M"],
    ].filter((v): v is number => v !== null);
    const mediumTermReturns = [returns["3M"], returns["6M"]].filter(
      (v): v is number => v !== null
    );
    const longTermReturns = [returns["1Y"]].filter(
      (v): v is number => v !== null
    );

    const shortTerm = this.classifyMomentum(shortTermReturns);
    const mediumTerm = this.classifyMomentum(mediumTermReturns);
    const longTerm = this.classifyMomentum(longTermReturns);

    const overallScore =
      this.momentumToScore(shortTerm) * 0.5 +
      this.momentumToScore(mediumTerm) * 0.3 +
      this.momentumToScore(longTerm) * 0.2;
    const overall = this.scoreToMomentum(overallScore);
    const interpretation = `${this.capitalizeFirst(overall)} momentum: ${shortTerm} short-term, ${mediumTerm} medium-term, ${longTerm} long-term`;

    return {
      short_term: shortTerm,
      medium_term: mediumTerm,
      long_term: longTerm,
      overall,
      interpretation,
    };
  }

  private classifyMomentum(returns: number[]): MomentumStrength {
    if (returns.length === 0) return "weak";
    const avg = returns.reduce((a, b) => a + b, 0) / returns.length;
    const allPositive = returns.every(r => r > 0);
    if (avg > 15 && allPositive) return "strong";
    if (avg >= 5 && allPositive) return "moderate";
    if (avg > 0) return "weak";
    return "negative";
  }

  private momentumToScore(momentum: MomentumStrength): number {
    const scores: Record<MomentumStrength, number> = {
      strong: 4,
      moderate: 3,
      weak: 2,
      negative: 1,
    };
    return scores[momentum];
  }

  private scoreToMomentum(score: number): MomentumStrength {
    if (score >= 3.5) return "strong";
    if (score >= 2.5) return "moderate";
    if (score >= 1.5) return "weak";
    return "negative";
  }

  private capitalizeFirst(str: string): string {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  private calculateMomentumScore(
    returns: TimeframeReturns,
    spyOutperformance: number,
    qqqOutperformance: number,
    trendConsistency: {
      all_positive: boolean;
      accelerating: boolean;
      decelerating: boolean;
    }
  ): number {
    const r1Y = returns["1Y"],
      r6M = returns["6M"],
      r3M = returns["3M"];
    let absoluteScore = 0;
    if (r1Y !== null) absoluteScore = Math.min(4, Math.max(0, r1Y / 12.5));
    else if (r6M !== null) absoluteScore = Math.min(4, Math.max(0, r6M / 6.25));
    else if (r3M !== null)
      absoluteScore = Math.min(4, Math.max(0, r3M / 3.125));

    const relativeScore =
      (spyOutperformance / 6) * 1.75 + (qqqOutperformance / 6) * 1.75;

    let trendScore = 0.5;
    if (trendConsistency.all_positive) trendScore += 1.5;
    if (trendConsistency.accelerating) trendScore += 0.5;
    else if (trendConsistency.decelerating)
      trendScore = Math.max(0, trendScore - 0.5);
    trendScore = Math.min(2.5, trendScore);

    return Math.min(
      10,
      Math.max(0, absoluteScore + relativeScore + trendScore)
    );
  }

  private generateSummary(
    score: number,
    signal: string,
    _overallClassification: MomentumStrength,
    spyOutperformance: number,
    qqqOutperformance: number,
    trendConsistency: {
      all_positive: boolean;
      accelerating: boolean;
      decelerating: boolean;
    }
  ): string {
    const builder = new SummaryBuilder();
    builder.add(
      `${this.capitalizeFirst(signal.replace(/_/g, " "))} (${round2(score)}/10)`
    );

    const benchmarks = [];
    if (spyOutperformance >= 4) benchmarks.push("SPY");
    if (qqqOutperformance >= 4) benchmarks.push("QQQ");
    if (benchmarks.length > 0)
      builder.add(`outperforming ${benchmarks.join(" and ")}`);

    if (trendConsistency.all_positive && trendConsistency.accelerating)
      builder.add("with accelerating uptrend");
    else if (trendConsistency.all_positive)
      builder.add("with consistent gains");
    else if (trendConsistency.decelerating) builder.add("but momentum slowing");

    return builder.build();
  }
}

export const stockMomentumService = new StockMomentumService();
