/**
 * @fileoverview Commodities trading signals.
 * Calculates trading signals for commodity futures.
 * Provides risk appetite metrics and overall commodity signals.
 */

import type { CommodityCurrencyResult } from "@data/types";
import { round2 } from "@data/utils";
import { RISK_APPETITE_THRESHOLDS } from "@data/config/technical-analysis";
import { COMMODITY_CONFIG } from "./config";
import type { SignalData } from "./types";

/**
 * Classify trend based on weekly change percentage and volatility
 */
export function classifyTrend(
  change1WPct: number,
  volatility: number | null
): { trend: string; strength: number } {
  if (!volatility || volatility === 0) {
    if (change1WPct > 2) return { trend: "strong_up", strength: 2 };
    if (change1WPct > 0.5) return { trend: "moderate_up", strength: 1 };
    if (change1WPct < -2) return { trend: "strong_down", strength: -2 };
    if (change1WPct < -0.5) return { trend: "moderate_down", strength: -1 };
    return { trend: "neutral", strength: 0 };
  }

  const dailyVol = volatility / Math.sqrt(252);
  const weeklyZScore = (change1WPct / dailyVol) * Math.sqrt(7);

  const absZ = Math.abs(weeklyZScore);
  let label: string;
  if (absZ >= 2.5)
    label = weeklyZScore > 0 ? "very_strong_up" : "very_strong_down";
  else if (absZ >= 1.5) label = weeklyZScore > 0 ? "strong_up" : "strong_down";
  else if (absZ >= 1.0)
    label = weeklyZScore > 0 ? "moderate_up" : "moderate_down";
  else if (absZ >= 0.5) label = weeklyZScore > 0 ? "weak_up" : "weak_down";
  else label = "neutral";

  const strength = Math.max(-3, Math.min(3, weeklyZScore));

  return { trend: label, strength: round2(strength) ?? 0 };
}

/**
 * Check if data is stale based on timestamp
 */
export function checkDataStaleness(
  lastTimestamp: string,
  thresholdMinutes: number
): {
  last_update: string;
  staleness_minutes: number;
  is_stale: boolean;
} {
  const now = Date.now();
  const lastUpdate = new Date(lastTimestamp).getTime();
  const stalenessMinutes = Math.floor((now - lastUpdate) / (1000 * 60));

  return {
    last_update: new Date(lastTimestamp).toISOString(),
    staleness_minutes: stalenessMinutes,
    is_stale: stalenessMinutes > thresholdMinutes,
  };
}

/**
 * Calculate confidence score based on data availability, signal strength, and quality
 */
export function calculateConfidence(
  dataAvailability: number,
  signalStrength: number,
  dataQuality: number
): number {
  const confidence =
    dataAvailability * 0.4 + signalStrength * 0.4 + dataQuality * 0.2;
  return Math.round(Math.max(0, Math.min(100, confidence * 100)));
}

/**
 * Calculate market signals from commodity data
 */
export function calculateMarketSignals(
  results: CommodityCurrencyResult,
  signalData: Record<string, SignalData>,
  successfulFetches: number,
  staleDataCount: number
): void {
  const dataAvailability = successfulFetches / COMMODITY_CONFIG.length;
  const dataQuality = 1 - staleDataCount / Math.max(1, successfulFetches);

  const goldStrength = signalData.gold?.strength ?? 0;
  const oilStrength = signalData.crude_oil?.strength ?? 0;
  const copperStrength = signalData.copper?.strength ?? 0;
  const vixLevel = results.market_signals.vix_level;
  let riskScore = 0;
  let riskFactors = 0;

  if (signalData.crude_oil) {
    riskScore += oilStrength * 0.3;
    riskFactors++;
  }
  if (signalData.gold) {
    riskScore -= goldStrength * 0.3;
    riskFactors++;
  }
  if (signalData.copper) {
    riskScore += copperStrength * 0.2;
    riskFactors++;
  }
  if (vixLevel) {
    const vixDeviation = (vixLevel - 20) / 10;
    const vixFactor = Math.max(-1, Math.min(1, -vixDeviation));
    riskScore += vixFactor * 0.2;
    riskFactors++;
  }

  let riskAppetite = "moderate";
  if (riskScore > RISK_APPETITE_THRESHOLDS.STRONG_RISK_ON)
    riskAppetite = "strong_risk_on";
  else if (riskScore > RISK_APPETITE_THRESHOLDS.RISK_ON)
    riskAppetite = "risk_on";
  else if (riskScore < RISK_APPETITE_THRESHOLDS.STRONG_RISK_OFF)
    riskAppetite = "strong_risk_off";
  else if (riskScore < RISK_APPETITE_THRESHOLDS.RISK_OFF)
    riskAppetite = "risk_off";

  const riskConfidence = calculateConfidence(
    dataAvailability,
    Math.abs(riskScore) / 2,
    dataQuality
  );

  let inflationScore = 0;
  let inflationFactors = 0;

  if (signalData.crude_oil) {
    inflationScore += signalData.crude_oil.change1MPct * 0.5;
    inflationFactors++;
  }
  if (signalData.gold) {
    inflationScore += signalData.gold.change1MPct * 0.3;
    inflationFactors++;
  }
  if (signalData.copper) {
    inflationScore += signalData.copper.change1MPct * 0.2;
    inflationFactors++;
  }

  const avgInflationChange =
    inflationFactors > 0 ? inflationScore / inflationFactors : 0;

  let inflationExpectations = "stable";
  if (avgInflationChange > 5) inflationExpectations = "rising_fast";
  else if (avgInflationChange > 2) inflationExpectations = "rising";
  else if (avgInflationChange < -5) inflationExpectations = "falling_fast";
  else if (avgInflationChange < -2) inflationExpectations = "falling";

  const inflationConfidence = calculateConfidence(
    dataAvailability,
    Math.abs(avgInflationChange) / 10,
    dataQuality
  );

  let growthScore = 0;
  let growthFactors = 0;

  if (signalData.crude_oil) {
    growthScore += oilStrength * 0.4;
    growthFactors++;
  }
  if (signalData.copper) {
    growthScore += copperStrength * 0.4;
    growthFactors++;
  }
  if (signalData.us_dollar) {
    const dollarImpact = signalData.us_dollar.strength;
    if (dollarImpact > 1 && oilStrength < 0) {
      growthScore -= 0.2;
    }
    growthFactors++;
  }

  let growthOutlook = "neutral";
  if (growthScore > 1) growthOutlook = "strong_positive";
  else if (growthScore > 0.3) growthOutlook = "positive";
  else if (growthScore < -1) growthOutlook = "strong_negative";
  else if (growthScore < -0.3) growthOutlook = "negative";

  const growthConfidence = calculateConfidence(
    dataAvailability,
    Math.abs(growthScore) / 2,
    dataQuality
  );

  results.market_signals.risk_appetite = riskAppetite;
  results.market_signals.risk_appetite_confidence = riskConfidence;
  results.market_signals.inflation_expectations = inflationExpectations;
  results.market_signals.inflation_confidence = inflationConfidence;
  results.market_signals.growth_outlook = growthOutlook;
  results.market_signals.growth_confidence = growthConfidence;

  if (riskConfidence < 50) {
    results.warnings.push(
      "Risk appetite signal has low confidence due to missing or stale data"
    );
  }
  if (inflationConfidence < 50) {
    results.warnings.push(
      "Inflation expectations signal has low confidence due to missing or stale data"
    );
  }
  if (growthConfidence < 50) {
    results.warnings.push(
      "Growth outlook signal has low confidence due to missing or stale data"
    );
  }
}
