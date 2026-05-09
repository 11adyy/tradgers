/**
 * @fileoverview Definitions barrel — aggregate all tool groups.
 */

import { MARKET_TOOLS } from "./market";
import { STOCK_TOOLS } from "./stock";
import { RESEARCH_TOOLS } from "./research";
import { TECHNICAL_TOOLS } from "./technicals";
import { OPTIONS_TOOLS } from "./options";
import { EARNINGS_TOOLS } from "./earnings";
import { TAVILY_TOOLS } from "./tavily";
import { PORTFOLIO_TOOLS } from "./portfolio";
import type { ToolDefinition } from "../types";

export {
  MARKET_TOOLS,
  STOCK_TOOLS,
  RESEARCH_TOOLS,
  TECHNICAL_TOOLS,
  OPTIONS_TOOLS,
  EARNINGS_TOOLS,
  TAVILY_TOOLS,
  PORTFOLIO_TOOLS,
};

export const ALL_TOOLS: ReadonlyArray<ToolDefinition<unknown, unknown>> = [
  ...MARKET_TOOLS,
  ...STOCK_TOOLS,
  ...RESEARCH_TOOLS,
  ...TECHNICAL_TOOLS,
  ...OPTIONS_TOOLS,
  ...EARNINGS_TOOLS,
  ...TAVILY_TOOLS,
  ...PORTFOLIO_TOOLS,
];
