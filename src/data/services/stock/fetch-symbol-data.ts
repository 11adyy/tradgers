/**
 * @fileoverview Symbol data fetching utility.
 * Fetches bar data and quotes for stock symbols.
 * Handles data fetching from Alpaca with sorting and limits.
 */

import { alpacaClient } from "../../clients";
import { sortBarsAsc, BARS_LIMIT } from "../../utils";
import type { Bar, Quote, SymbolData } from "../../types";

export async function fetchSymbolData(
  symbols: string[],
  startDateStr: string,
  warnings: string[]
): Promise<SymbolData[]> {
  const [barsSettled, quotesSettled] = await Promise.all([
    Promise.allSettled(
      symbols.map(symbol =>
        alpacaClient.getBars(symbol, "1Day", BARS_LIMIT, startDateStr)
      )
    ),
    Promise.allSettled(
      symbols.map(symbol => alpacaClient.getLatestQuote(symbol))
    ),
  ]);

  return symbols.map((symbol, i) => {
    const barsResult = barsSettled[i];
    const quoteResult = quotesSettled[i];

    let bars: Bar[] = [];
    if (barsResult?.status === "fulfilled" && barsResult.value?.bars) {
      bars = sortBarsAsc(barsResult.value.bars);
    } else if (barsResult?.status === "rejected") {
      warnings.push(
        `${symbol} bars failed: ${barsResult.reason instanceof Error ? barsResult.reason.message : String(barsResult.reason)}`
      );
    }

    let quote: Quote | null = null;
    if (quoteResult?.status === "fulfilled") {
      quote = quoteResult.value;
    } else if (quoteResult?.status === "rejected") {
      warnings.push(
        `${symbol} quote failed: ${quoteResult.reason instanceof Error ? quoteResult.reason.message : String(quoteResult.reason)}`
      );
    }

    return { symbol, bars, quote };
  });
}
