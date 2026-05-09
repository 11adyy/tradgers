/**
 * @fileoverview Options tool definitions.
 * Options chain, put/call ratio, IV analysis.
 */

import { z } from "zod";
import {
  optionsChainService,
  putCallRatioService,
  ivAnalysisService,
} from "@data/services/options";
import { runBatch } from "../batch";
import type { ToolDefinition } from "../types";

const optionsChainSchema = z.object({
  symbols: z
    .array(z.string())
    .min(1)
    .max(25)
    .describe("Underlying symbols (up to 25)"),
  expiration_gte: z.string().optional().describe("Min expiration date"),
  expiration_lte: z.string().optional().describe("Max expiration date"),
  strike_gte: z.number().optional().describe("Min strike price"),
  strike_lte: z.number().optional().describe("Max strike price"),
  option_type: z
    .enum(["call", "put", "all"])
    .default("all")
    .describe("Option type"),
});

const getOptionsChainDef: ToolDefinition<z.infer<typeof optionsChainSchema>> = {
  name: "get_options_chain",
  title: "Get Options Chain",
  description: "Get options chain for multiple underlying symbols.",
  schema: optionsChainSchema,
  handler: async (args) =>
    runBatch(args.symbols, (symbol) =>
      optionsChainService.getOptionsChain({
        underlying: symbol,
        expirationGte: args.expiration_gte,
        expirationLte: args.expiration_lte,
        strikeGte: args.strike_gte,
        strikeLte: args.strike_lte,
        optionType: args.option_type,
      })
    ),
};

const underlyingsSchema = z.object({
  symbols: z
    .array(z.string())
    .min(1)
    .max(50)
    .describe("Underlying symbols (up to 50)"),
});

type UnderlyingsInput = z.infer<typeof underlyingsSchema>;

const getPutCallRatioDef: ToolDefinition<UnderlyingsInput> = {
  name: "get_put_call_ratio",
  title: "Get Put Call Ratio",
  description: "Get put/call ratio analysis for multiple symbols.",
  schema: underlyingsSchema,
  handler: async ({ symbols }) =>
    runBatch(symbols, (symbol) =>
      putCallRatioService.getPutCallRatio({ underlying: symbol })
    ),
};

const getIvAnalysisDef: ToolDefinition<UnderlyingsInput> = {
  name: "get_iv_analysis",
  title: "Get IV Analysis",
  description: "Get implied volatility analysis for multiple symbols.",
  schema: underlyingsSchema,
  handler: async ({ symbols }) =>
    runBatch(symbols, (symbol) =>
      ivAnalysisService.getIVAnalysis({ underlying: symbol })
    ),
};

export const OPTIONS_TOOLS: ReadonlyArray<ToolDefinition<unknown, unknown>> = [
  getOptionsChainDef as ToolDefinition<unknown, unknown>,
  getPutCallRatioDef as ToolDefinition<unknown, unknown>,
  getIvAnalysisDef as ToolDefinition<unknown, unknown>,
];
