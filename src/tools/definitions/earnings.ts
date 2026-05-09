/**
 * @fileoverview Earnings tool definitions.
 * Next earnings date with history and confidence levels.
 */

import { z } from "zod";
import { earningsService } from "@data/services/earnings";
import { runBatch } from "../batch";
import type { ToolDefinition } from "../types";

const symbolsSchema = z.object({
  symbols: z
    .array(z.string())
    .min(1)
    .max(100)
    .describe("Stock symbols (up to 100)"),
});

const getNextEarningsDef: ToolDefinition<z.infer<typeof symbolsSchema>> = {
  name: "get_next_earnings",
  title: "Get Next Earnings",
  description:
    "Get next earnings date with history and confidence levels for multiple symbols.",
  schema: symbolsSchema,
  handler: async ({ symbols }) =>
    runBatch(
      symbols,
      async (symbol) => (await earningsService.getNextEarnings([symbol]))[0]
    ),
};

export const EARNINGS_TOOLS: ReadonlyArray<ToolDefinition<unknown, unknown>> = [
  getNextEarningsDef as ToolDefinition<unknown, unknown>,
];
