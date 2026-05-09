/**
 * @fileoverview Support and resistance analysis service.
 * Identifies key support and resistance levels using multiple methods.
 * Includes swing points, volume clusters, pivot points, and 52-week highs/lows.
 */

import { alpacaClient } from "../../clients";
import type { Bar } from "../../types";
import type {
  SupportResistanceResult,
  SupportLevel,
  ResistanceLevel,
  KeyLevels,
  RiskReward,
  FiftyTwoWeek,
  LevelStrength,
} from "../../types/support-resistance";
import { calculateSMA, calculateEMA, round2 } from "../../utils/indicators";
import {
  detectSwingHighs,
  detectSwingLows,
  countTouches,
  findLastTested,
  classifyStrength,
  consolidateSwingPoints,
} from "../../utils/swing-detection";
import { calculatePivotPoints } from "../../utils/pivot-points";
import {
  findVolumeClusters,
  isNearVolumeCluster,
  VolumeCluster,
} from "../../utils/volume-clusters";
import {
  sortBarsByDate,
  createInsufficientDataResponse,
} from "../../utils/service";
import { SummaryBuilder } from "../../utils/summary";
import { SUPPORT_RESISTANCE_CONFIG as CONFIG } from "../../config/technical-analysis";
import { createServiceLogger } from "../../utils/logger";

const log = createServiceLogger("SupportResistanceService");

export class SupportResistanceService {
  async getSupportResistance(
    symbol: string,
    lookbackDays: number = CONFIG.DEFAULT_LOOKBACK_DAYS
  ): Promise<SupportResistanceResult> {
    const timestamp = new Date().toISOString();

    try {
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - Math.ceil(lookbackDays * 1.5));
      const startDateStr = startDate.toISOString().split("T")[0];

      const barsResponse = await alpacaClient.getBars(
        symbol,
        "1Day",
        lookbackDays + 50,
        startDateStr
      );
      const bars: Bar[] = barsResponse.bars || [];

      if (!bars || bars.length < 50) {
        return createInsufficientDataResponse(
          symbol,
          bars?.length || 0,
          50
        ) as SupportResistanceResult;
      }

      const sortedBars = sortBarsByDate(bars);
      const currentBar = sortedBars[sortedBars.length - 1];
      if (!currentBar) {
        return createInsufficientDataResponse(
          symbol,
          sortedBars.length,
          50
        ) as SupportResistanceResult;
      }
      const currentPrice = round2(currentBar.c);

      const swingHighs = detectSwingHighs(sortedBars, CONFIG.SWING_WINDOW_SIZE);
      const swingLows = detectSwingLows(sortedBars, CONFIG.SWING_WINDOW_SIZE);
      const consolidatedHighs = consolidateSwingPoints(swingHighs);
      const consolidatedLows = consolidateSwingPoints(swingLows);
      const volumeClusters = findVolumeClusters(sortedBars, 1.0, 3);

      const sma50 = calculateSMA(sortedBars, 50);
      const sma200 = calculateSMA(sortedBars, 200);
      const ema20 = calculateEMA(sortedBars, 20);
      const secondToLastBar = sortedBars[sortedBars.length - 2];
      const previousBar = secondToLastBar ?? currentBar;
      const pivotPoints = calculatePivotPoints(previousBar);
      const fiftyTwoWeek = this.calculateFiftyTwoWeek(sortedBars, currentPrice);

      const supportLevels = this.buildSupportLevels(
        sortedBars,
        currentPrice,
        consolidatedLows,
        volumeClusters,
        sma50,
        sma200,
        ema20,
        pivotPoints
      );
      const resistanceLevels = this.buildResistanceLevels(
        sortedBars,
        currentPrice,
        consolidatedHighs,
        volumeClusters,
        sma50,
        sma200,
        ema20,
        pivotPoints
      );
      const keyLevels = this.calculateKeyLevels(
        supportLevels,
        resistanceLevels,
        currentPrice
      );
      const riskReward = this.calculateRiskReward(
        keyLevels,
        supportLevels,
        resistanceLevels
      );
      const summary = this.generateSummary(
        symbol,
        currentPrice,
        keyLevels,
        riskReward,
        fiftyTwoWeek
      );

      return {
        symbol,
        timestamp,
        current_price: currentPrice,
        support_levels: supportLevels,
        resistance_levels: resistanceLevels,
        key_levels: keyLevels,
        risk_reward: riskReward,
        pivot_points: { daily: pivotPoints },
        fifty_two_week: fiftyTwoWeek,
        summary,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      log.error(`Error for ${symbol}`, error, { symbol });
      return { symbol, error: message, timestamp };
    }
  }

  private buildSupportLevels(
    bars: Bar[],
    currentPrice: number,
    swingLows: Array<{ price: number; date: string }>,
    volumeClusters: VolumeCluster[],
    sma50: number | null,
    sma200: number | null,
    ema20: number | null,
    pivotPoints: { s1: number; s2: number; s3: number }
  ): SupportLevel[] {
    const levels: SupportLevel[] = [];

    for (const swing of swingLows) {
      if (swing.price < currentPrice) {
        const touches = countTouches(
          bars,
          swing.price,
          CONFIG.LEVEL_TOLERANCE_PCT,
          false
        );
        const lastTested = findLastTested(
          bars,
          swing.price,
          CONFIG.LEVEL_TOLERANCE_PCT,
          false
        );
        const hasVolumeSupport = isNearVolumeCluster(
          swing.price,
          volumeClusters,
          1.5
        );
        levels.push({
          price: swing.price,
          strength: this.adjustStrength(
            classifyStrength(touches),
            hasVolumeSupport
          ),
          type: "swing_low",
          touches,
          last_tested: lastTested,
        });
      }
    }

    this.addMALevels(levels, bars, currentPrice, sma50, sma200, ema20, false);
    this.addPivotLevels(
      levels,
      currentPrice,
      [pivotPoints.s1, pivotPoints.s2, pivotPoints.s3],
      false
    );

    levels.sort((a, b) => b.price - a.price);
    return levels.slice(0, CONFIG.MAX_LEVELS);
  }

  private buildResistanceLevels(
    bars: Bar[],
    currentPrice: number,
    swingHighs: Array<{ price: number; date: string }>,
    volumeClusters: VolumeCluster[],
    sma50: number | null,
    sma200: number | null,
    ema20: number | null,
    pivotPoints: { r1: number; r2: number; r3: number }
  ): ResistanceLevel[] {
    const levels: ResistanceLevel[] = [];

    for (const swing of swingHighs) {
      if (swing.price > currentPrice) {
        const touches = countTouches(
          bars,
          swing.price,
          CONFIG.LEVEL_TOLERANCE_PCT,
          true
        );
        const lastTested = findLastTested(
          bars,
          swing.price,
          CONFIG.LEVEL_TOLERANCE_PCT,
          true
        );
        const hasVolumeSupport = isNearVolumeCluster(
          swing.price,
          volumeClusters,
          1.5
        );
        levels.push({
          price: swing.price,
          strength: this.adjustStrength(
            classifyStrength(touches),
            hasVolumeSupport
          ),
          type: "swing_high",
          touches,
          last_tested: lastTested,
        });
      }
    }

    this.addMALevels(levels, bars, currentPrice, sma50, sma200, ema20, true);
    this.addPivotLevels(
      levels,
      currentPrice,
      [pivotPoints.r1, pivotPoints.r2, pivotPoints.r3],
      true
    );

    levels.sort((a, b) => a.price - b.price);
    return levels.slice(0, CONFIG.MAX_LEVELS);
  }

  private addMALevels(
    levels: Array<SupportLevel | ResistanceLevel>,
    bars: Bar[],
    currentPrice: number,
    sma50: number | null,
    sma200: number | null,
    ema20: number | null,
    isResistance: boolean
  ): void {
    const maLevels = [sma50, sma200, ema20].filter(
      (ma): ma is number => ma !== null
    );
    for (const ma of maLevels) {
      const isRelevant = isResistance ? ma > currentPrice : ma < currentPrice;
      const distancePct = isResistance
        ? ((ma - currentPrice) / ma) * 100
        : ((currentPrice - ma) / ma) * 100;
      if (isRelevant && distancePct <= CONFIG.MA_PROXIMITY_THRESHOLD_PCT) {
        const touches = countTouches(
          bars,
          ma,
          CONFIG.LEVEL_TOLERANCE_PCT,
          isResistance
        );
        const lastTested = findLastTested(
          bars,
          ma,
          CONFIG.LEVEL_TOLERANCE_PCT,
          isResistance
        );
        levels.push({
          price: round2(ma),
          strength:
            touches >= 3 ? "strong" : touches >= 2 ? "moderate" : "weak",
          type: "moving_average",
          touches,
          last_tested: lastTested,
        });
      }
    }
  }

  private addPivotLevels(
    levels: Array<SupportLevel | ResistanceLevel>,
    currentPrice: number,
    pivots: number[],
    isResistance: boolean
  ): void {
    for (const pivotLevel of pivots) {
      const isRelevant = isResistance
        ? pivotLevel > currentPrice
        : pivotLevel < currentPrice;
      const distancePct =
        (Math.abs(pivotLevel - currentPrice) / currentPrice) * 100;
      if (isRelevant && distancePct <= CONFIG.MA_PROXIMITY_THRESHOLD_PCT) {
        levels.push({
          price: pivotLevel,
          strength: "moderate",
          type: "pivot",
          touches: 1,
          last_tested: new Date().toISOString().slice(0, 10),
        });
      }
    }
  }

  private adjustStrength(
    baseStrength: LevelStrength,
    hasVolumeSupport: boolean
  ): LevelStrength {
    return hasVolumeSupport && baseStrength === "weak"
      ? "moderate"
      : baseStrength;
  }

  private calculateKeyLevels(
    supportLevels: SupportLevel[],
    resistanceLevels: ResistanceLevel[],
    currentPrice: number
  ): KeyLevels {
    const nearestSupport = supportLevels[0]?.price ?? null;
    const nearestResistance = resistanceLevels[0]?.price ?? null;
    const distanceToSupportPct =
      nearestSupport !== null
        ? round2(((currentPrice - nearestSupport) / currentPrice) * 100)
        : null;
    const distanceToResistancePct =
      nearestResistance !== null
        ? round2(((nearestResistance - currentPrice) / currentPrice) * 100)
        : null;

    return {
      nearest_support: nearestSupport,
      nearest_resistance: nearestResistance,
      distance_to_support_pct: distanceToSupportPct,
      distance_to_resistance_pct: distanceToResistancePct,
    };
  }

  private calculateRiskReward(
    keyLevels: KeyLevels,
    supportLevels?: SupportLevel[],
    resistanceLevels?: ResistanceLevel[]
  ): RiskReward {
    const { distance_to_support_pct, distance_to_resistance_pct } = keyLevels;

    if (
      distance_to_support_pct === null ||
      distance_to_resistance_pct === null
    ) {
      return {
        ratio: null,
        potential_upside_pct: distance_to_resistance_pct,
        potential_downside_pct:
          distance_to_support_pct !== null
            ? Math.abs(distance_to_support_pct)
            : null,
        assessment: "neutral",
      };
    }

    let downside = Math.abs(distance_to_support_pct);
    let upside = distance_to_resistance_pct;

    const firstSupport = supportLevels?.[0];
    const firstResistance = resistanceLevels?.[0];
    if (firstSupport)
      downside /= this.getReliabilityMultiplier(firstSupport.strength);
    if (firstResistance)
      upside /= this.getReliabilityMultiplier(firstResistance.strength);

    if (downside === 0)
      return {
        ratio: null,
        potential_upside_pct: round2(upside),
        potential_downside_pct: 0,
        assessment: "neutral",
      };

    const ratio = round2(upside / downside);
    const assessment: "favorable" | "neutral" | "unfavorable" =
      ratio >= 2 ? "favorable" : ratio >= 1 ? "neutral" : "unfavorable";

    return {
      ratio,
      potential_upside_pct: round2(upside),
      potential_downside_pct: round2(downside),
      assessment,
    };
  }

  private getReliabilityMultiplier(strength: LevelStrength): number {
    const multipliers: Record<LevelStrength, number> = {
      strong: 1.5,
      moderate: 1.0,
      weak: 0.7,
    };
    return multipliers[strength] || 1.0;
  }

  private calculateFiftyTwoWeek(
    bars: Bar[],
    currentPrice: number
  ): FiftyTwoWeek {
    const yearBars = bars.slice(-252);
    let high = -Infinity,
      low = Infinity;
    for (const bar of yearBars) {
      if (bar.h > high) high = bar.h;
      if (bar.l < low) low = bar.l;
    }
    const range = high - low;
    const positionPct =
      range > 0 ? round2(((currentPrice - low) / range) * 100) : 50;
    return {
      high: round2(high),
      low: round2(low),
      current_position_pct: isNaN(positionPct)
        ? 50
        : Math.max(0, Math.min(100, positionPct)),
    };
  }

  private generateSummary(
    symbol: string,
    currentPrice: number,
    keyLevels: KeyLevels,
    riskReward: RiskReward,
    fiftyTwoWeek: FiftyTwoWeek
  ): string {
    const builder = new SummaryBuilder();

    if (fiftyTwoWeek.current_position_pct >= 90)
      builder.add(`${symbol} trading near 52-week highs`);
    else if (fiftyTwoWeek.current_position_pct <= 10)
      builder.add(`${symbol} trading near 52-week lows`);
    else builder.add(`${symbol} at $${currentPrice}`);

    builder.addIf(
      keyLevels.nearest_support !== null,
      `nearest support at $${keyLevels.nearest_support}`
    );
    builder.addIf(
      keyLevels.nearest_resistance !== null,
      `resistance at $${keyLevels.nearest_resistance}`
    );
    builder.addIf(
      riskReward.ratio !== null,
      `Risk/reward ${riskReward.assessment} at ${riskReward.ratio}:1`
    );

    return builder.build(". ");
  }
}

export const supportResistanceService = new SupportResistanceService();
