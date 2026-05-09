/**
 * @fileoverview MCP (Model Context Protocol) formatting utilities.
 * Formats data and batch results for MCP protocol responses.
 * Provides consistent JSON structure for AI agent consumption.
 */

import type { BatchResult, BatchSummary } from "./batch-processor";

export function formatMcpContent(data: unknown): {
  content: { type: "text"; text: string }[];
} {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

export function formatMcpBatchResult<T>(results: BatchResult<T>[]): {
  content: { type: "text"; text: string }[];
} {
  const succeeded = results.filter(r => r.success);
  const failed = results.filter(r => !r.success);

  const output: {
    timestamp: string;
    summary: { total: number; succeeded: number; failed: number };
    results: BatchResult<T>[];
    failed_symbols?: string[];
  } = {
    timestamp: new Date().toISOString(),
    summary: {
      total: results.length,
      succeeded: succeeded.length,
      failed: failed.length,
    },
    results,
  };

  if (failed.length > 0) {
    output.failed_symbols = failed.map(r => r.symbol);
  }

  return formatMcpContent(output);
}

export function formatMcpBatchSummary<T>(batch: BatchSummary<T>): {
  content: { type: "text"; text: string }[];
} {
  const failed = batch.results.filter(r => !r.success);

  const output = {
    timestamp: new Date().toISOString(),
    summary: batch.summary,
    results: batch.results,
    ...(failed.length > 0 && { failed_symbols: failed.map(r => r.symbol) }),
  };

  return formatMcpContent(output);
}
