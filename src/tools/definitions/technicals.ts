/**
 * @fileoverview Technicals tool definitions.
 * Indicators, momentum, short interest, support/resistance.
 */

import { z } from "zod";
import {
  technicalIndicatorsService,
  stockMomentumService,
  shortInterestService,
  supportResistanceService,
} from "@data/services/technicals";
import { runBatch } from "../batch";
import type { ToolDefinition } from "../types";

const symbolsSchema = z.object({
  symbols: z
    .array(z.string())
    .min(1)
    .max(100)
    .describe("Stock symbols (up to 100)"),
});

type SymbolsInput = z.infer<typeof symbolsSchema>;

const getTechnicalIndicatorsDef: ToolDefinition<SymbolsInput> = {
  name: "get_technical_indicators",
  title: "Get Technical Indicators",
  description: "Get technical indicators for multiple symbols.",
  schema: symbolsSchema,
  handler: async ({ symbols }) =>
    runBatch(symbols, (symbol) =>
      technicalIndicatorsService.getTechnicalIndicators(symbol)
    ),
};

const getStockMomentumDef: ToolDefinition<SymbolsInput> = {
  name: "get_stock_momentum",
  title: "Get Stock Momentum",
  description: "Get momentum analysis for multiple symbols.",
  schema: symbolsSchema,
  handler: async ({ symbols }) =>
    runBatch(symbols, (symbol) => stockMomentumService.getStockMomentum(symbol)),
};

const getShortInterestDef: ToolDefinition<SymbolsInput> = {
  name: "get_short_interest",
  title: "Get Short Interest",
  description: "Get short interest data for multiple symbols.",
  schema: symbolsSchema,
  handler: async ({ symbols }) =>
    runBatch(symbols, (symbol) => shortInterestService.getShortInterest(symbol)),
};

const getSupportResistanceDef: ToolDefinition<SymbolsInput> = {
  name: "get_support_resistance",
  title: "Get Support Resistance",
  description: "Get support and resistance levels for multiple symbols.",
  schema: symbolsSchema,
  handler: async ({ symbols }) =>
    runBatch(symbols, (symbol) =>
      supportResistanceService.getSupportResistance(symbol)
    ),
};

export const TECHNICAL_TOOLS: ReadonlyArray<ToolDefinition<unknown, unknown>> = [
  getTechnicalIndicatorsDef as ToolDefinition<unknown, unknown>,
  getStockMomentumDef as ToolDefinition<unknown, unknown>,
  getShortInterestDef as ToolDefinition<unknown, unknown>,
  getSupportResistanceDef as ToolDefinition<unknown, unknown>,
];
