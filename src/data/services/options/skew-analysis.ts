/**
 * @fileoverview Options skew analysis service.
 * Calculates IV skewness and provides interpretation for options skew.
 * Analyzes the difference between OTM put and call IV.
 */

import type {
  OptionsContract,
  IVSkewAnalysis,
  IVSkewInterpretation,
} from "../../types/options";
import { daysToExpiration } from "../../utils/options";
import { round } from "../../utils/number";
import { IV_ANALYSIS_CONFIG } from "../../config/technical-analysis";
import { liquidityWeightedIVMean } from "./atm-detection";

export function calculateIVSkew(
  contracts: OptionsContract[],
  _atmStrike: number
): IVSkewAnalysis {
  const expirations = [...new Set(contracts.map(c => c.expiration))].sort();
  if (expirations.length === 0) {
    return {
      otm_put_iv_avg: 0,
      otm_call_iv_avg: 0,
      skew_value: 0,
      interpretation: "balanced",
      explanation: "No expiration data available for skew calculation",
    };
  }

  const nearestExpiry =
    expirations.find(
      exp => daysToExpiration(exp) >= IV_ANALYSIS_CONFIG.MIN_DTE_FOR_ATM
    ) ?? expirations[0];

  if (!nearestExpiry) {
    return {
      otm_put_iv_avg: 0,
      otm_call_iv_avg: 0,
      skew_value: 0,
      interpretation: "balanced",
      explanation: "No valid expiration found",
    };
  }

  const nearTerm = contracts.filter(
    c =>
      c.expiration === nearestExpiry &&
      c.iv > IV_ANALYSIS_CONFIG.MIN_IV_FOR_ATM_DETECTION
  );

  if (nearTerm.length === 0) {
    return {
      otm_put_iv_avg: 0,
      otm_call_iv_avg: 0,
      skew_value: 0,
      interpretation: "balanced",
      explanation: "No valid near-term contracts for skew calculation",
    };
  }

  const otmPuts = nearTerm.filter(
    c =>
      c.type === "put" &&
      typeof c.delta === "number" &&
      !isNaN(c.delta) &&
      Math.abs(c.delta) >= 0.2 &&
      Math.abs(c.delta) <= 0.3
  );

  const otmCalls = nearTerm.filter(
    c =>
      c.type === "call" &&
      typeof c.delta === "number" &&
      !isNaN(c.delta) &&
      c.delta >= 0.2 &&
      c.delta <= 0.3
  );

  const avgOTMPutIV = liquidityWeightedIVMean(otmPuts);
  const avgOTMCallIV = liquidityWeightedIVMean(otmCalls);

  const skewRatio = avgOTMCallIV > 0 ? avgOTMPutIV / avgOTMCallIV : 0;
  const skewValue = avgOTMPutIV - avgOTMCallIV;

  let interpretation: IVSkewInterpretation;
  let explanation: string;

  const { PUT_PREMIUM_THRESHOLD, CALL_PREMIUM_THRESHOLD } =
    IV_ANALYSIS_CONFIG.SKEW;

  if (avgOTMPutIV === 0 && avgOTMCallIV === 0) {
    interpretation = "balanced";
    explanation = "Insufficient 25-delta option data for skew calculation";
  } else if (avgOTMPutIV === 0) {
    interpretation = "balanced";
    explanation = "No 25-delta puts available - partial skew data only";
  } else if (avgOTMCallIV === 0) {
    interpretation = "balanced";
    explanation = "No 25-delta calls available - partial skew data only";
  } else if (skewRatio > PUT_PREMIUM_THRESHOLD) {
    interpretation = "put_premium";
    const richPct = round((skewRatio - 1) * 100, 1);
    explanation = `25-delta puts trade ${richPct}% rich to calls (ratio: ${round(skewRatio, 2)}) - defensive positioning`;
  } else if (skewRatio < CALL_PREMIUM_THRESHOLD) {
    interpretation = "call_premium";
    const richPct = round((1 - skewRatio) * 100, 1);
    explanation = `25-delta calls trade ${richPct}% rich to puts (ratio: ${round(skewRatio, 2)}) - speculative demand`;
  } else {
    interpretation = "balanced";
    explanation = `Skew ratio ${round(skewRatio, 2)} is within normal equity range (${CALL_PREMIUM_THRESHOLD}-${PUT_PREMIUM_THRESHOLD})`;
  }

  return {
    otm_put_iv_avg: round(avgOTMPutIV, 4),
    otm_call_iv_avg: round(avgOTMCallIV, 4),
    skew_value: round(skewValue, 4),
    interpretation,
    explanation,
  };
}
