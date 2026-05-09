/**
 * @fileoverview Portfolio allocation calculation service.
 * Calculates portfolio allocation recommendations based on conviction levels.
 * Provides position sizing and allocation suggestions.
 */

import type {
  PortfolioAllocationInput,
  PortfolioAllocationResult,
  StockAllocation,
  ConvictionLevel,
} from "../../types/calculations";
import { round2 } from "../../utils/indicators";

const CONVICTION_WEIGHTS: Record<ConvictionLevel, number> = {
  HIGH: 30,
  MEDIUM: 18,
  LOW: 12,
};

const DEFAULT_MAX_POSITION_PCT = 40;
const DEFAULT_MIN_INVESTED_PCT = 85;
const DEFAULT_MAX_POSITIONS = 8;
const DEFAULT_TARGET_CASH_PCT: number | undefined = undefined;

function validateInput(input: PortfolioAllocationInput): string[] {
  const errors: string[] = [];

  if (!input.recommendations || input.recommendations.length === 0) {
    errors.push("No recommendations provided");
  }

  if (input.total_equity <= 0) {
    errors.push("Total equity must be positive");
  }

  for (const rec of input.recommendations) {
    if (!rec.ticker || rec.ticker.trim() === "") {
      errors.push("All recommendations must have a ticker symbol");
    }
    if (rec.weighted_score < 0 || rec.weighted_score > 100) {
      errors.push(`Invalid weighted_score for ${rec.ticker}: must be 0-100`);
    }
    if (!["HIGH", "MEDIUM", "LOW"].includes(rec.conviction)) {
      errors.push(
        `Invalid conviction level for ${rec.ticker}: must be HIGH, MEDIUM, or LOW`
      );
    }
  }

  return errors;
}

export function calculatePortfolioAllocation(
  input: PortfolioAllocationInput
): PortfolioAllocationResult {
  const warnings: string[] = [];
  const adjustments: string[] = [];

  const validationErrors = validateInput(input);
  if (validationErrors.length > 0) {
    return {
      allocations: [],
      total_invested_pct: 0,
      cash_pct: 100,
      position_count: 0,
      constraints_met: false,
      adjustments_made: [],
      warnings: validationErrors,
    };
  }

  const maxPositionPct = input.max_position_pct ?? DEFAULT_MAX_POSITION_PCT;
  const maxPositions = input.max_positions ?? DEFAULT_MAX_POSITIONS;
  const targetCashPct = input.target_cash_pct ?? DEFAULT_TARGET_CASH_PCT;

  const maxInvestedPct =
    targetCashPct !== undefined ? 100 - targetCashPct : 100;

  const rawMinInvestedPct = input.min_invested_pct ?? DEFAULT_MIN_INVESTED_PCT;
  const minInvestedPct = Math.min(rawMinInvestedPct, maxInvestedPct);

  const sorted = [...input.recommendations].sort(
    (a, b) => b.weighted_score - a.weighted_score
  );

  const selected = sorted.slice(0, maxPositions);
  if (sorted.length > maxPositions) {
    adjustments.push(
      `Trimmed from ${sorted.length} to ${maxPositions} positions (max_positions constraint)`
    );
  }

  const allocations: StockAllocation[] = selected.map(rec => ({
    ticker: rec.ticker.toUpperCase(),
    weight_pct: CONVICTION_WEIGHTS[rec.conviction],
    dollar_amount: 0,
    conviction: rec.conviction,
  }));

  for (const alloc of allocations) {
    if (alloc.weight_pct > maxPositionPct) {
      adjustments.push(
        `Capped ${alloc.ticker} from ${alloc.weight_pct}% to ${maxPositionPct}% (max_position constraint)`
      );
      alloc.weight_pct = maxPositionPct;
    }
  }

  let totalWeight = allocations.reduce((sum, a) => sum + a.weight_pct, 0);

  if (targetCashPct !== undefined && allocations.length > 0) {
    const targetInvestedPct = maxInvestedPct;
    if (Math.abs(totalWeight - targetInvestedPct) > 0.01) {
      const scaleFactor = targetInvestedPct / totalWeight;
      adjustments.push(
        `Scaled allocations to ${targetInvestedPct}% invested to meet ${targetCashPct}% cash target`
      );
      for (const alloc of allocations) {
        const scaled = alloc.weight_pct * scaleFactor;
        alloc.weight_pct = Math.min(scaled, maxPositionPct);
      }
      totalWeight = allocations.reduce((sum, a) => sum + a.weight_pct, 0);
    }
  } else if (totalWeight < minInvestedPct && allocations.length > 0) {
    const scaleFactor = minInvestedPct / totalWeight;
    adjustments.push(
      `Scaled up allocations by ${round2((scaleFactor - 1) * 100)}% to meet ${minInvestedPct}% minimum invested`
    );

    for (const alloc of allocations) {
      const scaled = alloc.weight_pct * scaleFactor;
      alloc.weight_pct = Math.min(scaled, maxPositionPct);
    }

    totalWeight = allocations.reduce((sum, a) => sum + a.weight_pct, 0);
  }

  if (totalWeight < minInvestedPct - 0.1) {
    warnings.push(
      `Unable to reach ${minInvestedPct}% invested due to position caps. Current: ${round2(totalWeight)}%`
    );
  }

  if (targetCashPct !== undefined && totalWeight < maxInvestedPct - 0.1) {
    warnings.push(
      `Unable to reach ${maxInvestedPct}% invested (${targetCashPct}% cash target) due to position caps. Current: ${round2(totalWeight)}% invested, ${round2(100 - totalWeight)}% cash`
    );
  }

  if (totalWeight > maxInvestedPct + 0.1) {
    const scaleFactor = maxInvestedPct / totalWeight;
    if (targetCashPct !== undefined) {
      adjustments.push(
        `Scaled down to ${maxInvestedPct}% invested to meet ${targetCashPct}% cash target`
      );
    } else {
      adjustments.push(`Scaled down to fit 100% total allocation`);
    }
    for (const alloc of allocations) {
      alloc.weight_pct = alloc.weight_pct * scaleFactor;
    }
    totalWeight = maxInvestedPct;
  }

  for (const alloc of allocations) {
    alloc.weight_pct = round2(alloc.weight_pct);
  }

  totalWeight = round2(allocations.reduce((sum, a) => sum + a.weight_pct, 0));

  for (const alloc of allocations) {
    alloc.dollar_amount = round2((alloc.weight_pct / 100) * input.total_equity);
  }

  const cashPct = round2(100 - totalWeight);

  const TOLERANCE = 0.1;
  const cashTargetMet =
    targetCashPct === undefined || cashPct >= targetCashPct - TOLERANCE;
  const constraintsMet =
    allocations.every(a => a.weight_pct <= maxPositionPct + TOLERANCE) &&
    totalWeight >= minInvestedPct - TOLERANCE &&
    totalWeight <= maxInvestedPct + TOLERANCE &&
    allocations.length <= maxPositions &&
    cashTargetMet;

  return {
    allocations,
    total_invested_pct: totalWeight,
    cash_pct: cashPct,
    position_count: allocations.length,
    constraints_met: constraintsMet,
    adjustments_made: adjustments,
    warnings,
  };
}

export const portfolioAllocationService = {
  calculatePortfolioAllocation,
};
