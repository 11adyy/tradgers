/**
 * @fileoverview Options calculation utilities.
 * Provides options-specific calculations including liquidity-weighted IV.
 * Includes days-to-expiration and moneyness calculations.
 */

import type { OptionsContract } from "../types/options";
import { OPTIONS_CHAIN_CONFIG } from "../config/technical-analysis";

export function liquidityWeightedIV(
  contracts: OptionsContract[],
  minIV = OPTIONS_CHAIN_CONFIG.MIN_VALID_IV,
  maxIV = OPTIONS_CHAIN_CONFIG.MAX_VALID_IV,
  minSpreadPct = OPTIONS_CHAIN_CONFIG.MIN_SPREAD_PCT
): number {
  if (contracts.length === 0) return 0;

  const validContracts = contracts.filter(c => c.iv > minIV && c.iv < maxIV);
  if (validContracts.length === 0) return 0;

  let totalWeight = 0;
  let weightedSum = 0;

  for (const c of validContracts) {
    const spreadPct = Math.max(c.spread_pct, minSpreadPct);
    const weight = 1 / spreadPct;
    totalWeight += weight;
    weightedSum += c.iv * weight;
  }

  return totalWeight > 0 ? weightedSum / totalWeight : 0;
}

export function daysToExpiration(expirationDate: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiry = new Date(expirationDate);
  expiry.setHours(0, 0, 0, 0);
  return Math.ceil(
    (expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );
}
