/**
 * @fileoverview Earnings data service.
 * Fetches and analyzes earnings data from Yahoo Finance.
 * Calculates earnings patterns, beats/misses, and upcoming earnings dates.
 */

import type { BatchEarningsResult, EarningsEntry } from "../../types";
import { yahooFinanceService, type YahooModule } from "../yahoo";
import { computeEarningsPattern, toDateString } from "../../utils/data-utils";
import type {
  EarningsResult,
  EarningsResultSuccess,
  QuarterlyEarnings,
} from "../../types/results";
import type {
  YahooEarningsResult,
  YahooEarningsEntry,
} from "../../types/yahoo";
import { EARNINGS_CONFIG } from "../../config/technical-analysis";
import { createServiceLogger } from "../../utils/logger";

const log = createServiceLogger("EarningsService");

export class EarningsService {
  async getBatchEarnings(symbols: string[]): Promise<BatchEarningsResult> {
    const timestamp = new Date().toISOString();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    try {
      const earningsPromises = symbols.map(sym =>
        this.getEarningsForSymbol(sym, today)
      );
      const earningsResults = await Promise.all(earningsPromises);

      const earningsDates: EarningsEntry[] = earningsResults;
      const earningsImminent: string[] = [];
      const earningsSoon: string[] = [];

      for (const entry of earningsDates) {
        if (entry.days_until !== null) {
          if (entry.days_until <= EARNINGS_CONFIG.IMMINENT_DAYS) {
            earningsImminent.push(entry.symbol);
          } else if (entry.days_until <= EARNINGS_CONFIG.SOON_DAYS) {
            earningsSoon.push(entry.symbol);
          }
        }
      }

      return {
        timestamp,
        earnings_dates: earningsDates,
        earnings_imminent: earningsImminent,
        earnings_soon: earningsSoon,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      log.error("Batch error", error);
      return {
        error: message,
        timestamp,
      };
    }
  }

  private async getEarningsForSymbol(
    symbol: string,
    today: Date
  ): Promise<EarningsEntry> {
    const upperSymbol = symbol.toUpperCase();

    try {
      const result = await yahooFinanceService.fetchModules<{
        calendarEvents?: YahooEarningsResult["calendarEvents"];
      }>(upperSymbol, ["calendarEvents"]);

      const calendarEvents = result.calendarEvents;

      if (!calendarEvents) {
        return { symbol: upperSymbol, next_earnings: null, days_until: null };
      }

      const earnings = calendarEvents.earnings;
      let earningsDate: Date | null = null;

      if (
        earnings?.earningsDate &&
        Array.isArray(earnings.earningsDate) &&
        earnings.earningsDate.length > 0
      ) {
        const rawDate = earnings.earningsDate[0]?.raw;
        if (typeof rawDate === "number") {
          earningsDate = new Date(rawDate * 1000);
        }
      }

      if (!earningsDate || isNaN(earningsDate.getTime())) {
        return { symbol: upperSymbol, next_earnings: null, days_until: null };
      }

      if (earningsDate < today) {
        return { symbol: upperSymbol, next_earnings: null, days_until: null };
      }

      const daysUntil = Math.ceil(
        (earningsDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
      );
      const dateStr = earningsDate.toISOString().split("T")[0] ?? null;

      return {
        symbol: upperSymbol,
        next_earnings: dateStr,
        days_until: daysUntil,
      };
    } catch (error) {
      log.error(`Error for ${upperSymbol}`, error, { symbol: upperSymbol });
      return { symbol: upperSymbol, next_earnings: null, days_until: null };
    }
  }

  private readonly EARNINGS_MODULES: YahooModule[] = [
    "calendarEvents",
    "earningsHistory",
    "price",
    "defaultKeyStatistics",
    "summaryDetail",
  ];

  private async fetchSingleDetailedEarnings(
    symbol: string
  ): Promise<EarningsResult> {
    const result = await yahooFinanceService.fetchModules<YahooEarningsResult>(
      symbol,
      this.EARNINGS_MODULES
    );

    const nextDates = result.calendarEvents?.earnings?.nextEarningsDate || [];
    const earningsDates = result.calendarEvents?.earnings?.earningsDate || [];
    const priceTimestamps = [
      result.price?.earningsTimestamp,
      result.price?.earningsTimestampStart,
      result.price?.earningsTimestampEnd,
    ].filter(Boolean);
    const latestHistory = result.earningsHistory?.history?.[0];
    const historyDate = latestHistory?.earningsDate?.[0];

    const candidates: Array<{
      date: string;
      confidence: EarningsResultSuccess["confidence"];
    }> = [];

    for (const d of nextDates) {
      const ds = toDateString(d);
      if (ds) candidates.push({ date: ds, confidence: "forward_guidance" });
    }

    for (const d of earningsDates) {
      const ds = toDateString(d);
      if (ds) candidates.push({ date: ds, confidence: "forward_window" });
    }

    for (const ts of priceTimestamps) {
      const ds = toDateString(ts);
      if (ds) candidates.push({ date: ds, confidence: "price_timestamp" });
    }

    const historyEntries = Array.isArray(result.earningsHistory?.history)
      ? result.earningsHistory.history
      : [];

    const earningsPattern = computeEarningsPattern(historyEntries);
    const earningsHistory = this.buildEarningsHistory(historyEntries);

    const picked = candidates[0];
    if (picked) {
      return {
        symbol,
        source: "yahoo",
        success: true,
        next_earnings_date: picked.date,
        is_confirmed: true,
        confidence: picked.confidence,
        earnings_pattern: earningsPattern,
        earnings_history: earningsHistory,
      };
    }

    if (historyDate) {
      const dateValue = toDateString(historyDate);
      return {
        symbol,
        source: "yahoo",
        success: true,
        next_earnings_date: dateValue || undefined,
        is_confirmed: true,
        confidence: "historical_fallback",
        note: "Upcoming date not published; using most recent earnings date as fallback.",
        earnings_pattern: earningsPattern,
        earnings_history: earningsHistory,
      };
    }

    const availableFields = {
      has_nextEarningsDate: Array.isArray(nextDates) && nextDates.length > 0,
      has_earningsDate:
        Array.isArray(earningsDates) && earningsDates.length > 0,
      has_price_timestamp: priceTimestamps.length > 0,
      has_history: Boolean(latestHistory),
    };

    throw new Error(
      `No upcoming or historical earnings dates available. Available fields: ${JSON.stringify(availableFields)}`
    );
  }

  private buildEarningsHistory(
    historyEntries: YahooEarningsEntry[]
  ): QuarterlyEarnings[] {
    return historyEntries.slice(0, 4).map(entry => {
      const epsEstimate = entry.epsEstimate?.raw ?? null;
      const epsActual = entry.epsActual?.raw ?? null;
      const epsDifference = entry.epsDifference?.raw ?? null;
      const surprisePercent = entry.surprisePercent?.raw ?? null;

      let dateStr: string | null = null;
      const quarter = entry.quarter;
      if (quarter) {
        if (quarter.fmt) {
          dateStr = quarter.fmt;
        } else if (typeof quarter.raw === "number") {
          dateStr = new Date(quarter.raw * 1000).toISOString().slice(0, 10);
        }
      }

      let beatOrMiss: "beat" | "miss" | "inline" | "unknown" = "unknown";
      if (epsActual !== null && epsEstimate !== null) {
        if (epsActual > epsEstimate) beatOrMiss = "beat";
        else if (epsActual < epsEstimate) beatOrMiss = "miss";
        else beatOrMiss = "inline";
      }

      return {
        quarter_end_date: dateStr || "unknown",
        eps_estimate: epsEstimate,
        eps_actual: epsActual,
        eps_difference: epsDifference,
        surprise_percent: surprisePercent,
        beat_or_miss: beatOrMiss,
      };
    });
  }

  async getNextEarnings(symbols: string[]): Promise<EarningsResult[]> {
    const results: EarningsResult[] = [];

    for (const sym of symbols) {
      const symbol = sym.toUpperCase();
      try {
        const result = await this.fetchSingleDetailedEarnings(symbol);
        results.push(result);
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Unknown error";
        results.push({
          symbol,
          success: false,
          error: errorMessage,
        });
      }
    }

    return results;
  }
}

export const earningsService = new EarningsService();
