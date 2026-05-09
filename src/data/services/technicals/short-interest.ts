/**
 * @fileoverview Short interest analysis service.
 * Fetches and analyzes short interest data from Yahoo Finance.
 * Calculates squeeze potential and provides short interest metrics.
 */

import { yahooFinanceService } from "../yahoo/finance";
import type {
  ShortInterestResult,
  ShortData,
  SqueezePotential,
  ContrarianSignal,
} from "../../types";
import { round2 } from "../../utils";
import { extractNumber } from "../../utils/number";
import { SummaryBuilder } from "../../utils/summary";
import { SHORT_INTEREST_THRESHOLDS } from "../../config/technical-analysis";
import { createServiceLogger } from "../../utils/logger";

const log = createServiceLogger("ShortInterestService");

interface YahooFormattedNumber {
  raw: number;
  fmt: string;
  longFmt?: string;
}

interface YahooDefaultKeyStatistics {
  sharesShort?: number | YahooFormattedNumber;
  shortPercentOfFloat?: number | YahooFormattedNumber;
  shortRatio?: number | YahooFormattedNumber;
  dateShortInterest?: string | Date | YahooFormattedNumber;
}

interface YahooPrice {
  averageDailyVolume10Day?: number | YahooFormattedNumber;
}

export class ShortInterestService {
  async getShortInterest(symbol: string): Promise<ShortInterestResult> {
    const timestamp = new Date().toISOString();
    const upperSymbol = symbol.toUpperCase();

    try {
      const quoteSummary = await yahooFinanceService.fetchModules<{
        defaultKeyStatistics?: YahooDefaultKeyStatistics;
        price?: YahooPrice;
      }>(upperSymbol, ["defaultKeyStatistics", "price"]);

      const stats = quoteSummary.defaultKeyStatistics;
      const priceData = quoteSummary.price;

      if (!stats) {
        log.warn(`No defaultKeyStatistics data for ${upperSymbol}`, {
          symbol: upperSymbol,
        });
        return this.buildNoDataResponse(upperSymbol, timestamp);
      }

      const sharesShort = extractNumber(stats.sharesShort);
      const shortPercentOfFloatRaw = extractNumber(stats.shortPercentOfFloat);
      const shortPercentOfFloat =
        shortPercentOfFloatRaw !== null
          ? round2(shortPercentOfFloatRaw * 100)
          : null;
      const shortRatioRaw = extractNumber(stats.shortRatio);
      const shortRatio = shortRatioRaw !== null ? round2(shortRatioRaw) : null;

      const asOfDate = this.extractDate(stats.dateShortInterest);
      const avgDailyVolume10d = extractNumber(
        priceData?.averageDailyVolume10Day
      );

      if (shortPercentOfFloat === null && sharesShort === null) {
        return this.buildNoDataResponse(upperSymbol, timestamp);
      }

      const { dataAgeDays, freshnessWarning } =
        this.calculateDataFreshness(asOfDate);

      const shortData: ShortData = {
        shares_short: sharesShort,
        short_percent_of_float: shortPercentOfFloat,
        short_ratio: shortRatio,
        avg_daily_volume_10d: avgDailyVolume10d,
      };

      const squeezePotential = this.calculateSqueezePotential(shortData);
      const contrarianSignal = this.calculateContrarianSignal(shortData);

      let summary = this.generateSummary(
        shortData,
        squeezePotential,
        contrarianSignal
      );
      if (freshnessWarning) summary += ` Warning: ${freshnessWarning}`;

      return {
        symbol: upperSymbol,
        timestamp,
        as_of_date: asOfDate,
        data_age_days: dataAgeDays,
        freshness_warning: freshnessWarning,
        short_data: shortData,
        squeeze_potential: squeezePotential,
        contrarian_signal: contrarianSignal,
        summary,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      log.error(`Error for ${upperSymbol}`, error, { symbol: upperSymbol });
      return { symbol: upperSymbol, error: message, timestamp };
    }
  }

  private extractDate(
    dateShortInterest: string | Date | YahooFormattedNumber | undefined
  ): string | null {
    if (!dateShortInterest) return null;
    if (dateShortInterest instanceof Date)
      return dateShortInterest.toISOString().split("T")[0] ?? null;
    if (typeof dateShortInterest === "string")
      return dateShortInterest.split("T")[0] ?? null;
    if (typeof dateShortInterest === "object" && "raw" in dateShortInterest) {
      const rawDate = dateShortInterest.raw;
      if (typeof rawDate === "number")
        return new Date(rawDate * 1000).toISOString().split("T")[0] ?? null;
    }
    return null;
  }

  private calculateDataFreshness(asOfDate: string | null): {
    dataAgeDays: number | null;
    freshnessWarning: string | null;
  } {
    if (!asOfDate) return { dataAgeDays: null, freshnessWarning: null };
    const reportDate = new Date(asOfDate);
    const dataAgeDays = Math.floor(
      (Date.now() - reportDate.getTime()) / (1000 * 60 * 60 * 24)
    );
    const freshnessWarning =
      dataAgeDays > 14
        ? `Short interest data is ${dataAgeDays} days old (reported ${asOfDate}). FINRA data updates bi-monthly.`
        : null;
    return { dataAgeDays, freshnessWarning };
  }

  private buildNoDataResponse(
    symbol: string,
    timestamp: string
  ): ShortInterestResult {
    return {
      symbol,
      timestamp,
      as_of_date: null,
      data_age_days: null,
      freshness_warning: null,
      short_data: null,
      squeeze_potential: {
        risk_score: 0,
        signal: "low_squeeze_risk",
        interpretation: "No short interest data available",
      },
      contrarian_signal: {
        signal: "neutral",
        confidence: "low",
        interpretation: "Short interest data not available for this symbol",
      },
      summary: "Short interest data not available for this symbol.",
    };
  }

  private calculateSqueezePotential(data: ShortData): SqueezePotential {
    let riskScore = 0;
    const factors: string[] = [];
    const { short_percent_of_float: pctFloat, short_ratio: shortRatio } = data;
    const T = SHORT_INTEREST_THRESHOLDS;

    if (pctFloat !== null) {
      if (pctFloat > T.HIGH_PCT_FLOAT) {
        riskScore += 4;
        factors.push(`${pctFloat}% of float shorted (very high)`);
      } else if (pctFloat > T.ELEVATED_PCT_FLOAT) {
        riskScore += 2;
        factors.push(`${pctFloat}% of float shorted (elevated)`);
      } else if (pctFloat > T.MODERATE_PCT_FLOAT) {
        riskScore += 1;
      }
    }

    if (shortRatio !== null) {
      if (shortRatio > T.HIGH_SHORT_RATIO) {
        riskScore += 3;
        factors.push(`${shortRatio} days to cover (high)`);
      } else if (shortRatio > T.MODERATE_SHORT_RATIO) {
        riskScore += 2;
      } else if (shortRatio > T.LOW_SHORT_RATIO) {
        riskScore += 1;
      }
    }

    riskScore = Math.min(10, riskScore);
    const signal: SqueezePotential["signal"] =
      riskScore >= 7
        ? "high_squeeze_risk"
        : riskScore >= 4
          ? "moderate_squeeze_risk"
          : "low_squeeze_risk";
    const interpretation =
      factors.length > 0
        ? factors.slice(0, 2).join(", ")
        : "Normal short interest levels";

    return { risk_score: riskScore, signal, interpretation };
  }

  private calculateContrarianSignal(data: ShortData): ContrarianSignal {
    const pctFloat = data.short_percent_of_float;
    if (pctFloat === null) {
      return {
        signal: "neutral",
        confidence: "low",
        interpretation: "Insufficient data for contrarian analysis",
      };
    }

    const T = SHORT_INTEREST_THRESHOLDS;
    if (pctFloat > T.STRONG_CONTRARIAN_PCT) {
      return {
        signal: "strong_contrarian_buy",
        confidence: "medium",
        interpretation:
          "Very high short interest - potential squeeze if positive catalyst emerges",
      };
    }
    if (pctFloat > T.CONTRARIAN_PCT) {
      return {
        signal: "contrarian_buy",
        confidence: "medium",
        interpretation:
          "High short interest - contrarian opportunity if sentiment shifts",
      };
    }
    if (pctFloat > T.NEUTRAL_PCT) {
      return {
        signal: "neutral",
        confidence: "medium",
        interpretation: "Moderate short interest - no strong contrarian signal",
      };
    }
    return {
      signal: "neutral",
      confidence: "low",
      interpretation: "Minimal short interest - no contrarian angle",
    };
  }

  private generateSummary(
    data: ShortData,
    squeeze: SqueezePotential,
    contrarian: ContrarianSignal
  ): string {
    const builder = new SummaryBuilder();
    builder.addIf(
      data.short_percent_of_float !== null,
      `${data.short_percent_of_float}% short`
    );
    builder.addIf(squeeze.signal === "high_squeeze_risk", "high squeeze risk");
    builder.addIf(
      squeeze.signal === "moderate_squeeze_risk",
      "moderate squeeze risk"
    );
    builder.addIf(
      contrarian.signal === "strong_contrarian_buy",
      "strong contrarian buy signal"
    );
    builder.addIf(
      contrarian.signal === "contrarian_buy",
      "contrarian buy signal"
    );

    return builder.length === 0
      ? "Normal short interest levels."
      : builder.build();
  }
}

export const shortInterestService = new ShortInterestService();
