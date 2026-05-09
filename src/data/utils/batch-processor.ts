/**
 * @fileoverview Batch processing utilities.
 * Provides concurrent processing with rate limiting, retries, and error handling.
 * Used throughout the application for multi-symbol operations.
 */

import pLimit from "p-limit";
import {
  getErrorMessage,
  ExternalAPIRateLimitError,
  ExternalAPITimeoutError,
} from "../errors";
import { isBatchResultError } from "./type-guards";

export type BatchResult<T> = BatchResultSuccess<T> | BatchResultError;

export interface BatchResultSuccess<T> {
  symbol: string;
  success: true;
  data: T;
}

export interface BatchResultError {
  symbol: string;
  success: false;
  error: string;
  retryable?: boolean;
}

export interface BatchProcessOptions {
  normalizeCase?: boolean;
  concurrency?: number;
  failFast?: boolean;
  delayBetweenMs?: number;
  maxRetries?: number;
  retryDelayMs?: number;
}

export interface BatchSummary<T> {
  results: BatchResult<T>[];
  summary: {
    total: number;
    succeeded: number;
    failed: number;
    retryable_failures: number;
  };
}

function isRetryableError(error: unknown): boolean {
  if (error instanceof ExternalAPIRateLimitError) return true;
  if (error instanceof ExternalAPITimeoutError) return true;
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return (
      msg.includes("rate limit") ||
      msg.includes("timeout") ||
      msg.includes("429") ||
      msg.includes("503") ||
      msg.includes("502") ||
      msg.includes("network")
    );
  }
  return false;
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function processWithRetry<T>(
  symbol: string,
  processor: (symbol: string) => Promise<T>,
  maxRetries: number,
  retryDelayMs: number
): Promise<BatchResult<T>> {
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const data = await processor(symbol);
      return { symbol, success: true, data };
    } catch (error) {
      lastError = error;

      if (!isRetryableError(error) || attempt === maxRetries) {
        break;
      }

      const backoffDelay = retryDelayMs * Math.pow(2, attempt);
      const jitter = Math.random() * 100;
      await delay(backoffDelay + jitter);
    }
  }

  return {
    symbol,
    success: false,
    error: getErrorMessage(lastError),
    retryable: isRetryableError(lastError),
  };
}

export async function batchProcessSymbols<T>(
  symbols: string[],
  processor: (symbol: string) => Promise<T>,
  options: BatchProcessOptions = {}
): Promise<BatchResult<T>[]> {
  const {
    normalizeCase = true,
    concurrency = 3,
    failFast = false,
    delayBetweenMs = 100,
    maxRetries = 2,
    retryDelayMs = 200,
  } = options;

  const normalizedSymbols = normalizeCase
    ? symbols.map(s => s.toUpperCase())
    : symbols;

  if (concurrency <= 1) {
    const results: BatchResult<T>[] = [];
    for (let i = 0; i < normalizedSymbols.length; i++) {
      const symbol = normalizedSymbols[i];
      if (symbol === undefined) continue;
      const result = await processWithRetry(
        symbol,
        processor,
        maxRetries,
        retryDelayMs
      );

      if (!result.success && failFast) {
        throw new Error(result.error);
      }

      results.push(result);

      if (i < normalizedSymbols.length - 1 && delayBetweenMs > 0) {
        await delay(delayBetweenMs);
      }
    }
    return results;
  }

  const limiter = pLimit(concurrency);

  const promises = normalizedSymbols.map((symbol, index) =>
    limiter(async () => {
      if (index > 0 && delayBetweenMs > 0) {
        const staggerDelay = (index % concurrency) * delayBetweenMs;
        if (staggerDelay > 0) {
          await delay(staggerDelay);
        }
      }

      const result = await processWithRetry(
        symbol,
        processor,
        maxRetries,
        retryDelayMs
      );

      if (!result.success && failFast) {
        throw new Error(result.error);
      }

      return { index, result };
    })
  );

  const resolved = await Promise.all(promises);

  const results: BatchResult<T>[] = [];
  for (const { index, result } of resolved) {
    results[index] = result;
  }

  return results;
}

export async function batchProcessWithSummary<T>(
  symbols: string[],
  processor: (symbol: string) => Promise<T>,
  options: BatchProcessOptions = {}
): Promise<BatchSummary<T>> {
  const results = await batchProcessSymbols(symbols, processor, options);

  const succeeded = results.filter(r => r.success).length;
  const failed = results.filter(r => !r.success).length;
  const retryableFailures = results.filter(
    (r): r is BatchResultError => isBatchResultError(r) && r.retryable === true
  ).length;

  return {
    results,
    summary: {
      total: results.length,
      succeeded,
      failed,
      retryable_failures: retryableFailures,
    },
  };
}
