/**
 * @fileoverview ATM (At-The-Money) detection service.
 * Identifies ATM options contracts based on dynamic moneyness thresholds.
 * Calculates liquidity-weighted IV and interpolates ATM IV.
 */

import type { OptionsContract } from "../../types/options";
import { daysToExpiration, liquidityWeightedIV } from "../../utils/options";
import { median, standardDeviation } from "../../utils/number";
import { IV_ANALYSIS_CONFIG } from "../../config/technical-analysis";

export function liquidityWeightedIVMean(contracts: OptionsContract[]): number {
  return liquidityWeightedIV(contracts, 0.01, 5.0, 0.1);
}

export function getDynamicMoneynessThreshold(dte: number): number {
  if (dte <= 30) return 0.025;
  if (dte <= 60) return 0.05;
  return 0.075;
}

export function interpolateATMIV(
  contracts: OptionsContract[],
  theoreticalATM: number
): number {
  if (contracts.length === 0) return 0;

  const strikes = [...new Set(contracts.map(c => c.strike))].sort(
    (a, b) => a - b
  );
  if (strikes.length === 0) return 0;

  let lowerStrike: number | null = null;
  let upperStrike: number | null = null;

  for (const strike of strikes) {
    if (strike <= theoreticalATM) {
      lowerStrike = strike;
    }
    if (strike >= theoreticalATM && upperStrike === null) {
      upperStrike = strike;
    }
  }

  if (lowerStrike === theoreticalATM || upperStrike === theoreticalATM) {
    const exactStrike =
      lowerStrike === theoreticalATM ? lowerStrike : upperStrike;
    if (!exactStrike) return 0;
    const exactContracts = contracts.filter(
      c => c.strike === exactStrike && c.iv > 0.05
    );
    return liquidityWeightedIVMean(exactContracts);
  }

  if (lowerStrike === null || upperStrike === null) {
    const closestStrike = lowerStrike ?? upperStrike;
    if (!closestStrike) return 0;
    const closestContracts = contracts.filter(
      c => c.strike === closestStrike && c.iv > 0.05
    );
    return liquidityWeightedIVMean(closestContracts);
  }

  const lowerContracts = contracts.filter(
    c => c.strike === lowerStrike && c.iv > 0.05
  );
  const upperContracts = contracts.filter(
    c => c.strike === upperStrike && c.iv > 0.05
  );

  const lowerIV = liquidityWeightedIVMean(lowerContracts);
  const upperIV = liquidityWeightedIVMean(upperContracts);

  if (lowerIV === 0 && upperIV === 0) return 0;
  if (lowerIV === 0) return upperIV;
  if (upperIV === 0) return lowerIV;

  const distToLower = theoreticalATM - lowerStrike;
  const distToUpper = upperStrike - theoreticalATM;
  const totalDist = distToLower + distToUpper;

  const lowerWeight = distToUpper / totalDist;
  const upperWeight = distToLower / totalDist;

  return lowerIV * lowerWeight + upperIV * upperWeight;
}

export function filterForATMDetection(
  contracts: OptionsContract[]
): OptionsContract[] {
  return contracts.filter(
    c =>
      c.iv > IV_ANALYSIS_CONFIG.MIN_IV_FOR_ATM_DETECTION &&
      c.iv < IV_ANALYSIS_CONFIG.MAX_IV_FOR_ATM_DETECTION &&
      c.delta !== 0 &&
      c.gamma > 0 &&
      c.spread_pct < IV_ANALYSIS_CONFIG.MAX_SPREAD_PCT_FOR_ATM &&
      c.last_updated
  );
}

export function calculateDynamicIVBounds(contracts: OptionsContract[]): {
  min: number;
  max: number;
} {
  const validIVs = contracts
    .filter(c => c.iv > 0.01 && c.iv < 5.0)
    .map(c => c.iv);

  if (validIVs.length === 0) {
    return { min: 0.08, max: 0.8 };
  }

  const medianIV = median(validIVs);
  const stdDev = standardDeviation(validIVs);

  const dynamicMin = Math.max(0.01, medianIV - 3 * stdDev);
  const dynamicMax = Math.min(5.0, medianIV + 3 * stdDev);

  return { min: dynamicMin, max: dynamicMax };
}

export function filterCleanContracts(
  contracts: OptionsContract[],
  atmStrike: number,
  ivBounds: { min: number; max: number }
): OptionsContract[] {
  return contracts.filter(c => {
    if (c.iv < ivBounds.min || c.iv > ivBounds.max) return false;
    if (c.delta === 0 || c.gamma === 0 || c.vega === 0) return false;
    if (c.spread_pct > 10) return false;

    const moneyness = Math.abs(c.strike - atmStrike) / atmStrike;
    if (moneyness > 0.2) return false;

    if (!c.last_updated) return false;

    return true;
  });
}

export function findATMStrike(
  contracts: OptionsContract[],
  currentPrice?: number
): number {
  if (contracts.length === 0) return 0;

  const expirations = [...new Set(contracts.map(c => c.expiration))].sort();
  if (expirations.length === 0) return 0;

  const nearestExpiry =
    expirations.find(exp => daysToExpiration(exp) >= 3) ?? expirations[0];
  if (!nearestExpiry) return 0;

  const nearTermContracts = contracts.filter(
    c => c.expiration === nearestExpiry
  );
  if (nearTermContracts.length === 0) return 0;

  const callsWithDelta = nearTermContracts.filter(
    c =>
      c.type === "call" &&
      typeof c.delta === "number" &&
      !isNaN(c.delta) &&
      c.delta > 0.3 &&
      c.delta < 0.7 &&
      c.iv > 0.05
  );

  if (callsWithDelta.length > 0) {
    const nearestToHalf = callsWithDelta.reduce((closest, c) =>
      Math.abs(c.delta - 0.5) < Math.abs(closest.delta - 0.5) ? c : closest
    );
    const deltaBasedStrike = nearestToHalf.strike;

    if (currentPrice) {
      const deviation =
        Math.abs(deltaBasedStrike - currentPrice) / currentPrice;
      if (deviation <= 0.2) {
        return deltaBasedStrike;
      }
    } else {
      return deltaBasedStrike;
    }
  }

  if (currentPrice) {
    const strikes = [...new Set(nearTermContracts.map(c => c.strike))].sort(
      (a, b) => a - b
    );
    if (strikes.length > 0) {
      return strikes.reduce((closest, strike) =>
        Math.abs(strike - currentPrice) < Math.abs(closest - currentPrice)
          ? strike
          : closest
      );
    }
  }

  const contractsWithSpread = nearTermContracts.filter(
    c => c.spread_pct > 0 && c.spread_pct < 50
  );
  if (contractsWithSpread.length > 0) {
    const tightestSpread = contractsWithSpread.reduce((best, c) =>
      c.spread_pct < best.spread_pct ? c : best
    );
    return tightestSpread.strike;
  }

  const allStrikes = [...new Set(nearTermContracts.map(c => c.strike))].sort(
    (a, b) => a - b
  );
  if (allStrikes.length > 0) {
    const midIndex = Math.floor(allStrikes.length / 2);
    return allStrikes[midIndex] ?? 0;
  }

  return 0;
}
