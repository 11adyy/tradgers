/**
 * @fileoverview Correlation matrix calculation service.
 * Calculates correlation between stocks and major indices.
 * Provides correlation matrices and summaries for portfolio analysis.
 */

import { alpacaClient } from "@data/clients/alpaca";
import type { Bar } from "@data/types/market-data";
import { PERIOD_TO_DAYS } from "@data/types/correlation";
import type {
  CorrelationMatrixResult,
  CorrelationPeriod,
} from "@data/types/correlation";
import { MIN_DATA_POINTS_BY_PERIOD, type DatedReturn } from "./types";
import {
  calculateDatedReturns,
  findCommonDates,
  alignReturnsByDate,
  calculateCorrelationMatrix,
  calculateCorrelation,
  extractPairs,
  calculateSummary,
} from "./calculator";

export class CorrelationService {
  async getCorrelationMatrix(
    symbols: string[],
    period: CorrelationPeriod = "6mo",
    benchmark?: string
  ): Promise<CorrelationMatrixResult> {
    // Global validation
    if (symbols.length < 2) {
      throw new Error("At least 2 symbols required for correlation analysis");
    }

    if (symbols.length > 50) {
      throw new Error("Maximum 50 symbols allowed for correlation analysis");
    }

    const warnings: string[] = [];

    const normalizedSymbols = symbols
      .map(s => s.trim().toUpperCase())
      .filter(s => s.length > 0);

    if (normalizedSymbols.length < 2) {
      throw new Error(
        "At least 2 valid symbols required after normalization. Check for empty or whitespace-only symbols."
      );
    }

    const uniqueSymbols = [...new Set(normalizedSymbols)];
    if (uniqueSymbols.length !== normalizedSymbols.length) {
      throw new Error(
        "Duplicate symbols detected. Each symbol should appear only once."
      );
    }

    const normalizedBenchmark = benchmark?.trim().toUpperCase();

    if (normalizedBenchmark !== undefined) {
      if (normalizedBenchmark.length === 0) {
        throw new Error("Benchmark symbol cannot be empty or whitespace-only.");
      }

      if (normalizedSymbols.includes(normalizedBenchmark)) {
        throw new Error(
          `Benchmark symbol '${normalizedBenchmark}' is already in the symbol list. ` +
            `Benchmark should be different from portfolio symbols for meaningful beta analysis.`
        );
      }
    }

    // Add warning for very short periods
    if (period === "1w" || period === "1mo") {
      warnings.push(
        `Warning: ${period} period may produce noisy/unreliable correlations. Consider using '3mo' or longer for more stable results.`
      );
    }

    const allSymbols = normalizedBenchmark
      ? [...normalizedSymbols, normalizedBenchmark]
      : normalizedSymbols;

    const limit = PERIOD_TO_DAYS[period];

    const daysToFetch = Math.ceil(limit * 1.5);
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - daysToFetch);

    const startDateStr =
      startDate.toISOString().split("T")[0] ??
      startDate.toISOString().slice(0, 10);
    const priceData = await this.fetchPriceData(
      allSymbols,
      limit,
      startDateStr,
      warnings
    );

    const minDataPoints = MIN_DATA_POINTS_BY_PERIOD[period];

    const validSymbols = normalizedSymbols.filter(symbol => {
      const data = priceData.get(symbol);
      if (!data || data.length < minDataPoints) {
        warnings.push(
          `${symbol}: Insufficient data (${data?.length || 0} bars, need ${minDataPoints})`
        );
        return false;
      }
      return true;
    });

    if (validSymbols.length < 2) {
      const errorDetails = normalizedSymbols
        .map(s => {
          const data = priceData.get(s);
          return `${s}: ${data?.length || 0} bars`;
        })
        .join(", ");
      throw new Error(
        `At least 2 symbols with sufficient data required. ` +
          `Found: ${errorDetails}. Need at least ${minDataPoints} bars per symbol. ` +
          `Warnings: ${warnings.join("; ")}`
      );
    }

    const datedReturns = new Map<string, DatedReturn[]>();

    for (const symbol of validSymbols) {
      const bars = priceData.get(symbol)!;
      const returns = calculateDatedReturns(bars, warnings, symbol);
      datedReturns.set(symbol, returns);
    }

    const commonDates = findCommonDates(validSymbols, datedReturns);

    if (commonDates.length < minDataPoints) {
      throw new Error(
        `Insufficient overlapping data points: ${commonDates.length} common dates found, ` +
          `need at least ${minDataPoints}. Symbols may have different trading schedules or data gaps.`
      );
    }

    if (commonDates.length < 30) {
      warnings.push(
        `Statistical Warning: Only ${commonDates.length} observations available. ` +
          `Correlation estimates with <30 observations have low statistical reliability. ` +
          `Consider using a longer period (3mo or greater) for more reliable results.`
      );
    }

    const alignedReturns = new Map<string, number[]>();
    for (const symbol of validSymbols) {
      const symbolDatedReturns = datedReturns.get(symbol)!;
      const aligned = alignReturnsByDate(symbolDatedReturns, commonDates);
      alignedReturns.set(symbol, aligned);
    }

    const matrix = calculateCorrelationMatrix(validSymbols, alignedReturns);

    const pairs = extractPairs(validSymbols, matrix);

    let benchmarkCorrelations = null;
    if (normalizedBenchmark) {
      const benchmarkData = priceData.get(normalizedBenchmark);
      if (benchmarkData && benchmarkData.length >= minDataPoints) {
        const benchmarkDatedReturns = calculateDatedReturns(
          benchmarkData,
          warnings,
          normalizedBenchmark
        );

        const alignedBenchmarkReturns = alignReturnsByDate(
          benchmarkDatedReturns,
          commonDates
        );

        if (alignedBenchmarkReturns.length >= minDataPoints) {
          benchmarkCorrelations = {
            benchmark: normalizedBenchmark,
            correlations: {} as Record<string, number>,
          };

          for (const symbol of validSymbols) {
            const symbolReturns = alignedReturns.get(symbol)!;
            const corr = calculateCorrelation(
              symbolReturns,
              alignedBenchmarkReturns
            );
            benchmarkCorrelations.correlations[symbol] = Number(
              corr.toFixed(2)
            );
          }
        } else {
          warnings.push(
            `${normalizedBenchmark}: Insufficient overlapping data with portfolio symbols (${alignedBenchmarkReturns.length} vs ${minDataPoints} needed)`
          );
        }
      } else {
        warnings.push(
          `${normalizedBenchmark}: Insufficient benchmark data (${benchmarkData?.length || 0} bars, need ${minDataPoints})`
        );
      }
    }

    const summary = calculateSummary(pairs);

    return {
      symbols: validSymbols,
      period,
      trading_days: commonDates.length,
      matrix,
      pairs,
      benchmark_correlations: benchmarkCorrelations,
      summary,
      warnings,
    };
  }

  private async fetchPriceData(
    symbols: string[],
    limit: number,
    startDate: string,
    warnings: string[]
  ): Promise<Map<string, Bar[]>> {
    const priceData = new Map<string, Bar[]>();

    await Promise.all(
      symbols.map(async symbol => {
        try {
          const { bars } = await alpacaClient.getBars(
            symbol,
            "1Day",
            limit,
            startDate
          );
          if (bars && bars.length > 0) {
            priceData.set(symbol, bars);
          } else {
            warnings.push(
              `${symbol}: No data returned from API (requested ${limit} bars from ${startDate})`
            );
          }
        } catch (error) {
          warnings.push(
            `${symbol}: Failed to fetch data - ${error instanceof Error ? error.message : "Unknown error"}`
          );
        }
      })
    );

    return priceData;
  }
}

export const correlationService = new CorrelationService();
