/**
 * @fileoverview Correlation calculation utilities.
 * Provides correlation calculation functions for time series data.
 * Includes Pearson correlation coefficient and summary generation.
 */

import type { Bar } from "@data/types/market-data";
import type {
  CorrelationPair,
  CorrelationSummary,
} from "@data/types/correlation";
import type { DatedReturn } from "./types";

/**
 * Calculate Pearson correlation coefficient between two return series
 */
export function calculateCorrelation(x: number[], y: number[]): number {
  const n = x.length;

  if (n !== y.length || n === 0) {
    return 0;
  }

  const meanX = x.reduce((sum, val) => sum + val, 0) / n;
  const meanY = y.reduce((sum, val) => sum + val, 0) / n;

  let covariance = 0;
  let varianceX = 0;
  let varianceY = 0;

  for (let i = 0; i < n; i++) {
    const xi = x[i];
    const yi = y[i];
    if (xi === undefined || yi === undefined) continue;

    const dx = xi - meanX;
    const dy = yi - meanY;

    covariance += dx * dy;
    varianceX += dx * dx;
    varianceY += dy * dy;
  }

  const stdX = Math.sqrt(varianceX / n);
  const stdY = Math.sqrt(varianceY / n);

  if (stdX === 0 || stdY === 0) {
    return 0;
  }

  return covariance / (n * stdX * stdY);
}

/**
 * Calculate dated returns from price bars, filtering out invalid prices
 * Sorts bars chronologically first to ensure correct return calculation
 */
export function calculateDatedReturns(
  bars: Bar[],
  warnings: string[],
  symbol: string
): DatedReturn[] {
  // Sort bars chronologically to handle potentially unsorted API responses
  // This is critical because returns are calculated as (current - previous) / previous
  const sortedBars = [...bars].sort((a, b) => {
    const dateA = new Date(a.t).getTime();
    const dateB = new Date(b.t).getTime();
    return dateA - dateB;
  });

  const returns: DatedReturn[] = [];
  let invalidPriceCount = 0;

  for (let i = 1; i < sortedBars.length; i++) {
    const prevBar = sortedBars[i - 1];
    const currBar = sortedBars[i];
    if (!prevBar || !currBar) continue;

    const prevClose = prevBar.c;
    const currClose = currBar.c;
    const date = currBar.t.split("T")[0] ?? "";

    if (prevClose > 0 && currClose > 0) {
      returns.push({
        date,
        return: Math.log(currClose / prevClose),
      });
    } else {
      invalidPriceCount++;
    }
  }

  if (invalidPriceCount > 0) {
    warnings.push(
      `${symbol}: Excluded ${invalidPriceCount} return(s) due to invalid price data (zero or negative)`
    );
  }

  return returns;
}

/**
 * Find dates that are common across all symbol return series
 */
export function findCommonDates(
  symbols: string[],
  datedReturns: Map<string, DatedReturn[]>
): string[] {
  if (symbols.length === 0) return [];

  const dateSets = symbols.map(symbol => {
    const returns = datedReturns.get(symbol);
    return new Set(returns?.map(r => r.date) ?? []);
  });

  const firstDates = dateSets[0];
  if (!firstDates) return [];

  const commonDates = Array.from(firstDates).filter(date => {
    return dateSets.every(dateSet => dateSet.has(date));
  });

  return commonDates.sort();
}

/**
 * Align returns to a common set of dates
 */
export function alignReturnsByDate(
  datedReturns: DatedReturn[],
  commonDates: string[]
): number[] {
  const dateToReturn = new Map<string, number>();

  for (const item of datedReturns) {
    if (dateToReturn.has(item.date)) {
      throw new Error(
        `Duplicate date detected in return series: ${item.date}. This indicates corrupted price data.`
      );
    }
    dateToReturn.set(item.date, item.return);
  }

  return commonDates.map(date => {
    const returnValue = dateToReturn.get(date);
    if (returnValue === undefined) {
      throw new Error(
        `Internal error: Common date ${date} not found in return series. This is a bug.`
      );
    }
    return returnValue;
  });
}

/**
 * Calculate full correlation matrix for a set of symbols
 */
export function calculateCorrelationMatrix(
  symbols: string[],
  returns: Map<string, number[]>
): number[][] {
  const n = symbols.length;
  const matrix: number[][] = Array(n)
    .fill(0)
    .map(() => Array(n).fill(0));

  for (let i = 0; i < n; i++) {
    const rowI = matrix[i];
    const symbolI = symbols[i];
    if (!rowI || !symbolI) continue;

    for (let j = 0; j < n; j++) {
      const rowJ = matrix[j];
      const symbolJ = symbols[j];
      if (!rowJ || !symbolJ) continue;

      if (i === j) {
        rowI[j] = 1.0;
      } else if (j > i) {
        const returnsI = returns.get(symbolI);
        const returnsJ = returns.get(symbolJ);
        if (!returnsI || !returnsJ) continue;

        const corr = calculateCorrelation(returnsI, returnsJ);
        rowI[j] = Number(corr.toFixed(2));
        rowJ[i] = rowI[j] ?? 0;
      }
    }
  }

  return matrix;
}

/**
 * Classify correlation strength into categorical buckets
 */
export function classifyCorrelationStrength(
  correlation: number
): "high" | "moderate" | "low" | "none" {
  const abs = Math.abs(correlation);

  if (abs >= 0.7) return "high";
  if (abs >= 0.4) return "moderate";
  if (abs >= 0.2) return "low";
  return "none";
}

/**
 * Extract correlation pairs from matrix and sort by absolute correlation
 */
export function extractPairs(
  symbols: string[],
  matrix: number[][]
): CorrelationPair[] {
  const pairs: CorrelationPair[] = [];

  for (let i = 0; i < symbols.length; i++) {
    const row = matrix[i];
    const symbolI = symbols[i];
    if (!row || !symbolI) continue;

    for (let j = i + 1; j < symbols.length; j++) {
      const correlation = row[j];
      const symbolJ = symbols[j];
      if (correlation === undefined || !symbolJ) continue;

      pairs.push({
        pair: `${symbolI}-${symbolJ}`,
        correlation,
        strength: classifyCorrelationStrength(correlation),
      });
    }
  }

  pairs.sort((a, b) => Math.abs(b.correlation) - Math.abs(a.correlation));

  return pairs;
}

/**
 * Calculate summary statistics for correlation pairs
 */
export function calculateSummary(pairs: CorrelationPair[]): CorrelationSummary {
  if (pairs.length === 0) {
    return {
      highest_correlation: { pair: "N/A", value: 0 },
      lowest_correlation: { pair: "N/A", value: 0 },
      average_correlation: 0,
      average_abs_correlation: 0,
      pairs_above_80: 0,
      pairs_above_60: 0,
    };
  }

  const firstPair = pairs[0];
  if (!firstPair) {
    return {
      highest_correlation: { pair: "N/A", value: 0 },
      lowest_correlation: { pair: "N/A", value: 0 },
      average_correlation: 0,
      average_abs_correlation: 0,
      pairs_above_80: 0,
      pairs_above_60: 0,
    };
  }

  let highest = firstPair;
  let lowest = firstPair;

  for (const pair of pairs) {
    if (pair.correlation > highest.correlation) {
      highest = pair;
    }
    if (pair.correlation < lowest.correlation) {
      lowest = pair;
    }
  }

  const sum = pairs.reduce((acc, p) => acc + p.correlation, 0);
  const average = sum / pairs.length;

  const absSum = pairs.reduce((acc, p) => acc + Math.abs(p.correlation), 0);
  const averageAbs = absSum / pairs.length;

  const pairsAbove80 = pairs.filter(p => Math.abs(p.correlation) >= 0.8).length;
  const pairsAbove60 = pairs.filter(p => Math.abs(p.correlation) >= 0.6).length;

  return {
    highest_correlation: {
      pair: highest.pair,
      value: highest.correlation,
    },
    lowest_correlation: {
      pair: lowest.pair,
      value: lowest.correlation,
    },
    average_correlation: Number(average.toFixed(2)),
    average_abs_correlation: Number(averageAbs.toFixed(2)),
    pairs_above_80: pairsAbove80,
    pairs_above_60: pairsAbove60,
  };
}
