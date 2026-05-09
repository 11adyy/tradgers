/**
 * @fileoverview Technical indicators service.
 * Calculates comprehensive technical indicators for stocks.
 * Includes RSI, MACD, Bollinger Bands, volume metrics, and trend analysis.
 */

import { alpacaClient } from "../../clients";
import type { Bar, TechnicalIndicatorsResult } from "../../types";
import {
  calculateSMA,
  calculateEMA,
  calculateRSI,
  calculateMACD,
  calculateBollingerBands,
  calculateVolumeMetricsTechnical,
  detectGoldenDeathCross,
  detectMacdCrossover,
  getPeriodStartDate,
  round2,
} from "../../utils/indicators";
import {
  sortBarsByDate,
  createInsufficientDataResponse,
  clampScore,
} from "../../utils/service";
import { getOverallSignal, getSignalStrength } from "../../utils/signal";
import { SummaryBuilder } from "../../utils/summary";
import {
  RSI_CONFIG,
  VOLUME_CONFIG,
  BOLLINGER_CONFIG,
  SCORE_WEIGHTS,
} from "../../config/technical-analysis";
import { createServiceLogger } from "../../utils/logger";

const log = createServiceLogger("TechnicalIndicatorsService");

interface ScoreContribution {
  rsi: number;
  macd: number;
  ma: number;
  volume: number;
  bollinger: number;
}

export class TechnicalIndicatorsService {
  async getTechnicalIndicators(
    symbol: string,
    period: string = "1y"
  ): Promise<TechnicalIndicatorsResult> {
    const timestamp = new Date().toISOString();

    try {
      const startDate = getPeriodStartDate(period);
      const barsResponse = await alpacaClient.getBars(
        symbol,
        "1Day",
        400,
        startDate
      );
      const bars: Bar[] = barsResponse.bars || [];

      if (!bars || bars.length < 50) {
        return createInsufficientDataResponse(
          symbol,
          bars?.length || 0,
          50
        ) as TechnicalIndicatorsResult;
      }

      const sortedBars = sortBarsByDate(bars);
      const lastBar = sortedBars[sortedBars.length - 1];
      if (!lastBar) {
        return createInsufficientDataResponse(
          symbol,
          sortedBars.length,
          50
        ) as TechnicalIndicatorsResult;
      }
      const currentPrice = lastBar.c;
      const secondToLastBar = sortedBars[sortedBars.length - 2];
      const previousPrice = secondToLastBar?.c ?? currentPrice;
      const change1d = round2(currentPrice - previousPrice);
      const change1dPct = round2(
        ((currentPrice - previousPrice) / previousPrice) * 100
      );

      const rsiValue = calculateRSI(sortedBars, RSI_CONFIG.PERIOD);
      const macdResult = calculateMACD(sortedBars, 12, 26, 9);
      const sma50 = calculateSMA(sortedBars, 50);
      const sma200 = calculateSMA(sortedBars, 200);
      const ema20 = calculateEMA(sortedBars, 20);
      const bollingerResult = calculateBollingerBands(sortedBars, 20, 2);
      const volumeMetrics = calculateVolumeMetricsTechnical(sortedBars, 20);

      if (
        rsiValue === null ||
        macdResult === null ||
        sma50 === null ||
        ema20 === null ||
        bollingerResult === null ||
        volumeMetrics === null
      ) {
        return {
          symbol,
          error: "Insufficient data to calculate all indicators",
          timestamp,
        };
      }

      const rsiSignal = this.getRsiSignal(rsiValue);
      const rsiInterpretation = this.getRsiInterpretation(rsiValue, rsiSignal);

      const macdSignal = detectMacdCrossover(macdResult.histogramHistory);
      const macdInterpretation = this.getMacdInterpretation(
        macdSignal,
        macdResult.histogram
      );

      const { goldenCross, lookbackDays } = detectGoldenDeathCross(sortedBars);
      const priceVsSma50 = round2(((currentPrice - sma50) / sma50) * 100);
      const priceVsSma200 =
        sma200 !== null
          ? round2(((currentPrice - sma200) / sma200) * 100)
          : null;
      const maInterpretation = this.getMaInterpretation(
        goldenCross,
        lookbackDays,
        priceVsSma50
      );

      const bollingerSignal = this.getBollingerSignal(
        currentPrice,
        bollingerResult
      );
      const bollingerInterpretation =
        this.getBollingerInterpretation(bollingerSignal);

      const volumeSignal = this.getVolumeSignal(volumeMetrics.ratio);
      const volumeInterpretation = this.getVolumeInterpretation(
        volumeSignal,
        volumeMetrics
      );

      const scores = this.calculateScoreContributions({
        rsiValue,
        rsiSignal,
        macdSignal,
        macdHistogram: macdResult.histogram,
        goldenCross,
        priceVsSma50: priceVsSma50 ?? 0,
        volumeSignal,
        volumeRatio: volumeMetrics.ratio,
        bollingerSignal,
        bollingerPosition: bollingerResult.position,
      });

      const scoreSum =
        scores.rsi * SCORE_WEIGHTS.RSI +
        scores.macd * SCORE_WEIGHTS.MACD +
        scores.ma * SCORE_WEIGHTS.MOVING_AVERAGES +
        scores.volume * SCORE_WEIGHTS.VOLUME +
        scores.bollinger * SCORE_WEIGHTS.BOLLINGER;
      const overallScore = isNaN(scoreSum) ? 5 : round2(scoreSum);
      const overallSignal = getOverallSignal(overallScore);
      const summary = this.generateSummary(overallSignal, overallScore, {
        rsiSignal,
        macdSignal,
        goldenCross,
        volumeSignal,
      });

      return {
        symbol,
        timestamp,
        price: {
          current: round2(currentPrice),
          change_1d: change1d,
          change_1d_pct: change1dPct,
        },
        indicators: {
          rsi: {
            value: rsiValue,
            period: RSI_CONFIG.PERIOD,
            signal: rsiSignal,
            interpretation: rsiInterpretation,
          },
          macd: {
            macd_line: macdResult.macdLine,
            signal_line: macdResult.signalLine,
            histogram: macdResult.histogram,
            signal: macdSignal,
            interpretation: macdInterpretation,
          },
          moving_averages: {
            sma_50: sma50,
            sma_200: sma200,
            ema_20: ema20,
            price_vs_sma50: priceVsSma50,
            price_vs_sma200: priceVsSma200,
            golden_cross: goldenCross,
            interpretation: maInterpretation,
          },
          bollinger_bands: {
            upper: bollingerResult.upper,
            middle: bollingerResult.middle,
            lower: bollingerResult.lower,
            bandwidth: bollingerResult.bandwidth,
            position: bollingerResult.position,
            signal: bollingerSignal,
            interpretation: bollingerInterpretation,
          },
          volume: {
            current: volumeMetrics.current,
            avg_20d: volumeMetrics.avg,
            volume_ratio: volumeMetrics.ratio,
            signal: volumeSignal,
            interpretation: volumeInterpretation,
          },
        },
        overall_technical_score: overallScore,
        overall_signal: overallSignal,
        summary,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      log.error(`Error for ${symbol}`, error, { symbol });
      return { symbol, error: message, timestamp };
    }
  }

  private getRsiSignal(
    rsiValue: number
  ): "oversold" | "neutral" | "overbought" {
    if (rsiValue < RSI_CONFIG.OVERSOLD) return "oversold";
    if (rsiValue > RSI_CONFIG.OVERBOUGHT) return "overbought";
    return "neutral";
  }

  private getRsiInterpretation(rsiValue: number, signal: string): string {
    if (signal === "oversold")
      return `RSI at ${rsiValue} suggests oversold conditions, potential bounce.`;
    if (signal === "overbought")
      return `RSI at ${rsiValue} suggests overbought conditions, potential pullback.`;
    return `RSI at ${rsiValue} is neutral.`;
  }

  private getMacdInterpretation(signal: string, histogram: number): string {
    if (signal === "bullish_crossover")
      return "MACD crossed above signal line, bullish momentum.";
    if (signal === "bearish_crossover")
      return "MACD crossed below signal line, bearish momentum.";
    return histogram > 0
      ? "MACD above signal line, positive momentum."
      : "MACD below signal line, negative momentum.";
  }

  private getMaInterpretation(
    goldenCross: boolean,
    lookbackDays: number,
    priceVsSma50: number
  ): string {
    const pricePos = priceVsSma50 > 0 ? "above" : "below";
    if (goldenCross) {
      return lookbackDays > 0
        ? `Golden cross ${lookbackDays}d ago. Price ${pricePos} SMA50.`
        : `SMA50 above SMA200 (bullish structure). Price ${pricePos} SMA50.`;
    }
    return lookbackDays > 0
      ? `Death cross ${lookbackDays}d ago. Price ${pricePos} SMA50.`
      : `SMA50 below SMA200 (bearish structure). Price ${pricePos} SMA50.`;
  }

  private getBollingerSignal(
    price: number,
    bb: { upper: number; lower: number; position: number }
  ): "above_upper" | "below_lower" | "near_upper" | "near_lower" | "neutral" {
    if (price < bb.lower) return "below_lower";
    if (price > bb.upper) return "above_upper";
    if (bb.position > 1 - BOLLINGER_CONFIG.NEAR_THRESHOLD) return "near_upper";
    if (bb.position < BOLLINGER_CONFIG.NEAR_THRESHOLD) return "near_lower";
    return "neutral";
  }

  private getBollingerInterpretation(signal: string): string {
    const interpretations: Record<string, string> = {
      above_upper:
        "Price broke above upper band, strong momentum or overbought.",
      below_lower: "Price broke below lower band, strong selling or oversold.",
      near_upper: "Price near upper band, potential resistance.",
      near_lower: "Price near lower band, potential support.",
      neutral: "Price within normal Bollinger range.",
    };
    return interpretations[signal] ?? "Price within normal Bollinger range.";
  }

  private getVolumeSignal(
    ratio: number
  ): "above_average" | "below_average" | "neutral" {
    if (ratio > VOLUME_CONFIG.ABOVE_THRESHOLD) return "above_average";
    if (ratio < VOLUME_CONFIG.BELOW_THRESHOLD) return "below_average";
    return "neutral";
  }

  private getVolumeInterpretation(
    signal: string,
    metrics: { ratio: number; is_intraday: boolean }
  ): string {
    const suffix = metrics.is_intraday ? " (Prior day - market open)" : "";
    if (signal === "above_average")
      return `Volume ${round2(metrics.ratio)}x average, confirming price action.${suffix}`;
    if (signal === "below_average")
      return `Volume ${round2(metrics.ratio)}x average, weak conviction.${suffix}`;
    return `Volume near average levels.${suffix}`;
  }

  private calculateScoreContributions(params: {
    rsiValue: number;
    rsiSignal: string;
    macdSignal: string;
    macdHistogram: number;
    goldenCross: boolean;
    priceVsSma50: number;
    volumeSignal: string;
    volumeRatio: number;
    bollingerSignal: string;
    bollingerPosition: number;
  }): ScoreContribution {
    let rsiScore = 5;
    if (params.rsiSignal === "oversold" && !isNaN(params.rsiValue)) {
      rsiScore = 7 + Math.min(3, (RSI_CONFIG.OVERSOLD - params.rsiValue) / 10);
    } else if (params.rsiSignal === "overbought" && !isNaN(params.rsiValue)) {
      rsiScore =
        3 - Math.min(3, (params.rsiValue - RSI_CONFIG.OVERBOUGHT) / 10);
    }

    let macdScore = 5;
    if (params.macdSignal === "bullish_crossover") macdScore = 8;
    else if (params.macdSignal === "bearish_crossover") macdScore = 2;
    else if (!isNaN(params.macdHistogram) && params.macdHistogram > 0)
      macdScore = 6;
    else if (!isNaN(params.macdHistogram)) macdScore = 4;

    let maScore = params.goldenCross ? 7 : 3;
    if (
      params.goldenCross &&
      !isNaN(params.priceVsSma50) &&
      params.priceVsSma50 > 0
    )
      maScore += 1.5;
    else if (
      !params.goldenCross &&
      !isNaN(params.priceVsSma50) &&
      params.priceVsSma50 < 0
    )
      maScore -= 1.5;

    let volumeScore = 5;
    if (params.volumeSignal === "above_average") volumeScore = 7;
    else if (params.volumeSignal === "below_average") volumeScore = 4;

    let bollingerScore = 5;
    if (params.bollingerSignal === "below_lower") bollingerScore = 8;
    else if (params.bollingerSignal === "near_lower") bollingerScore = 7;
    else if (params.bollingerSignal === "near_upper") bollingerScore = 4;
    else if (params.bollingerSignal === "above_upper") bollingerScore = 3;

    return {
      rsi: clampScore(rsiScore),
      macd: clampScore(macdScore),
      ma: clampScore(maScore),
      volume: clampScore(volumeScore),
      bollinger: clampScore(bollingerScore),
    };
  }

  private generateSummary(
    signal: "bullish" | "bearish" | "neutral",
    score: number,
    indicators: {
      rsiSignal: string;
      macdSignal: string;
      goldenCross: boolean;
      volumeSignal: string;
    }
  ): string {
    const signalWord =
      signal === "bullish"
        ? "Bullish"
        : signal === "bearish"
          ? "Bearish"
          : "Neutral";
    const strength = getSignalStrength(score);

    const builder = new SummaryBuilder();
    builder.addIf(
      indicators.macdSignal === "bullish_crossover",
      "MACD bullish cross"
    );
    builder.addIf(
      indicators.macdSignal === "bearish_crossover",
      "MACD bearish cross"
    );
    builder.addIf(indicators.rsiSignal === "oversold", "oversold RSI");
    builder.addIf(indicators.rsiSignal === "overbought", "overbought RSI");
    builder.addIf(indicators.goldenCross, "golden cross");
    builder.addIf(indicators.volumeSignal === "above_average", "high volume");

    const factorStr =
      builder.length > 0 ? ` Key: ${builder.build(", ", "")}.` : "";
    return `${signalWord} (${score}/10, ${strength}).${factorStr}`;
  }
}

export const technicalIndicatorsService = new TechnicalIndicatorsService();
