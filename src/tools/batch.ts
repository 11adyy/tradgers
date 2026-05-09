/**
 * @fileoverview Batch tool helpers.
 * Wraps per-symbol processors with the same concurrency/retry behavior the
 * MCP server used, and formats batch results for tool output.
 */

import { batchProcessSymbols } from "@data/utils/batch-processor";

export const BATCH_DEFAULTS = {
  concurrency: 3,
  delayBetweenMs: 150,
  maxRetries: 2,
  retryDelayMs: 300,
} as const;

export interface BatchResponseItem<T> {
  symbol: string;
  success: boolean;
  data?: T;
  error?: string;
}

export async function runBatch<T>(
  symbols: string[],
  processor: (symbol: string) => Promise<T>
): Promise<{ results: BatchResponseItem<T>[] }> {
  const results = await batchProcessSymbols(symbols, processor, {
    ...BATCH_DEFAULTS,
  });

  const shaped: BatchResponseItem<T>[] = results.map((r) => {
    if (r.success) {
      return { symbol: r.symbol, success: true, data: r.data };
    }
    return {
      symbol: r.symbol,
      success: false,
      error: r.error,
    };
  });

  return { results: shaped };
}
