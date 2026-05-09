/**
 * @fileoverview Portfolio calculation tool definitions.
 * Allocation, trade orders, portfolio state.
 */

import { z } from "zod";
import {
  portfolioAllocationService,
  tradeOrdersService,
} from "@data/services/calculations";
import { portfolioService } from "@data/services/portfolio";
import type { ToolDefinition } from "../types";

const allocationSchema = z.object({
  recommendations: z
    .array(
      z.object({
        ticker: z.string().describe("Stock symbol"),
        conviction: z
          .enum(["HIGH", "MEDIUM", "LOW"])
          .describe("Conviction level"),
        weighted_score: z
          .number()
          .min(0)
          .max(100)
          .describe("Weighted score from orchestrator (0-100)"),
      })
    )
    .min(1)
    .max(50)
    .describe("List of stock recommendations (up to 50)"),
  total_equity: z.number().positive().describe("Total portfolio equity in dollars"),
  max_position_pct: z
    .number()
    .min(5)
    .max(100)
    .default(40)
    .describe("Maximum weight per position (default 40%)"),
  min_invested_pct: z
    .number()
    .min(0)
    .max(100)
    .default(85)
    .describe("Minimum percentage to invest (default 85%)"),
  max_positions: z
    .number()
    .min(1)
    .max(20)
    .default(8)
    .describe("Maximum number of positions (default 8)"),
  target_cash_pct: z
    .number()
    .min(0)
    .max(100)
    .optional()
    .describe(
      "Target cash percentage. If specified, total invested will not exceed (100 - target_cash_pct)"
    ),
});

const calculatePortfolioAllocationDef: ToolDefinition<
  z.infer<typeof allocationSchema>
> = {
  name: "calculate_portfolio_allocation",
  title: "Calculate Portfolio Allocation",
  description:
    "Normalize stock recommendations into portfolio weights that meet constraints. Takes a list of stocks with conviction levels and returns exact weight allocations respecting max position size (40%), minimum invested (85%), target cash allocation, and max positions (8) constraints.",
  schema: allocationSchema,
  handler: async (args) =>
    portfolioAllocationService.calculatePortfolioAllocation({
      recommendations: args.recommendations,
      total_equity: args.total_equity,
      max_position_pct: args.max_position_pct,
      min_invested_pct: args.min_invested_pct,
      max_positions: args.max_positions,
      target_cash_pct: args.target_cash_pct,
    }),
};

const tradeOrdersSchema = z.object({
  current_positions: z
    .array(
      z.object({
        ticker: z.string().describe("Stock symbol"),
        shares: z.number().min(0).describe("Number of shares held"),
        market_value: z.number().min(0).describe("Current market value"),
      })
    )
    .describe("Current portfolio positions"),
  target_allocations: z
    .array(
      z.object({
        ticker: z.string().describe("Stock symbol"),
        target_weight_pct: z
          .number()
          .min(0)
          .max(100)
          .describe("Target weight percentage (0-100)"),
      })
    )
    .describe("Target portfolio allocations (weights must sum to <= 100%)"),
  total_equity: z.number().positive().describe("Total portfolio equity in dollars"),
  current_prices: z
    .record(z.string(), z.number())
    .describe("Map of ticker to current price (all prices must be positive)"),
  cash_available: z
    .number()
    .optional()
    .describe(
      "Available cash in account. If negative, warns to sell positions to cover deficit. NEVER place buys that would result in negative cash — margin trading is not allowed. Validates buy affordability against cash + sell proceeds"
    ),
});

const calculateTradeOrdersDef: ToolDefinition<
  z.infer<typeof tradeOrdersSchema>
> = {
  name: "calculate_trade_orders",
  title: "Calculate Trade Orders",
  description:
    "Generate exact trade orders to transition from current positions to target allocations. Returns SELL orders with qty and BUY orders with notional amounts. Execution sequence: all SELLs first, then BUYs. Target weights must sum to <= 100%. All prices must be positive. If cash_available is provided, validates that buys are affordable and warns with exact shortfall if not. Margin trading is NOT allowed — post-trade cash must stay non-negative. If cash is negative, sell positions to cover the deficit before buying. Response includes portfolio_after with projected positions, cash, and weights after trades.",
  schema: tradeOrdersSchema,
  handler: async (args) => tradeOrdersService.calculateTradeOrders(args),
};

const getPortfolioStateDef: ToolDefinition = {
  name: "get_portfolio_state",
  title: "Get Portfolio State",
  description:
    "Get complete portfolio state including account info, all positions with P&L, weights, and summary metrics.",
  schema: z.object({}),
  handler: async () => portfolioService.getPortfolioState(),
};

export const PORTFOLIO_TOOLS: ReadonlyArray<ToolDefinition<unknown, unknown>> = [
  calculatePortfolioAllocationDef as ToolDefinition<unknown, unknown>,
  calculateTradeOrdersDef as ToolDefinition<unknown, unknown>,
  getPortfolioStateDef,
];
