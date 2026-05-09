/**
 * @fileoverview Stock-level tool definitions.
 * Stock details, company profile, financial statements, screeners, peer group, symbol search.
 */

import { z } from "zod";
import {
  stockDataService,
  companyProfileService,
  financialStatementsService,
  screenerService,
  etfScreenerService,
  convertToEquityQuery,
  peerGroupService,
} from "@data/services/stock";
import { searchSymbol } from "@data/services/yahoo";
import {
  SCREENER_DESCRIPTION,
  ETF_SCREENER_DESCRIPTION,
} from "@data/config/tool-descriptions";
import { runBatch } from "../batch";
import type { ToolDefinition } from "../types";

const stockDetailsSchema = z.object({
  symbols: z
    .array(z.string())
    .min(1)
    .max(200)
    .describe("Stock symbols (up to 200)"),
});

const getStockDetailsDef: ToolDefinition<z.infer<typeof stockDetailsSchema>> = {
  name: "get_stock_details",
  title: "Get Stock Details",
  description:
    "Get stock data including price, returns, and volume for multiple symbols.",
  schema: stockDetailsSchema,
  handler: async ({ symbols }) => stockDataService.getStockDetails(symbols),
};

const companyProfileSchema = z.object({
  symbols: z
    .array(z.string())
    .min(1)
    .max(100)
    .describe("Stock symbols (up to 100)"),
});

const getCompanyProfileDef: ToolDefinition<
  z.infer<typeof companyProfileSchema>
> = {
  name: "get_company_profile",
  title: "Get Company Profile",
  description:
    "Get company profile with sector, industry, and description for multiple symbols.",
  schema: companyProfileSchema,
  handler: async ({ symbols }) =>
    companyProfileService.getCompanyProfiles(symbols),
};

const financialStatementsSchema = z.object({
  symbols: z
    .array(z.string())
    .min(1)
    .max(100)
    .describe("Stock symbols (up to 100)"),
});

const getFinancialStatementsDef: ToolDefinition<
  z.infer<typeof financialStatementsSchema>
> = {
  name: "get_financial_statements",
  title: "Get Financial Statements",
  description:
    "Get income statement, balance sheet, and cash flow for multiple symbols.",
  schema: financialStatementsSchema,
  handler: async ({ symbols }) =>
    runBatch(
      symbols,
      async (symbol) =>
        (await financialStatementsService.getFinancialStatements([symbol]))[0]
    ),
};

const screenerSchema = z.object({
  query: z
    .object({
      operator: z
        .string()
        .describe("Query operator: EQ, GT, LT, GTE, LTE, BTWN, IS-IN, AND, OR"),
      operands: z.array(z.unknown()).describe("Operands array"),
    })
    .describe("Screener query using operators and field names"),
  offset: z.number().default(0).describe("Pagination offset"),
  size: z.number().min(1).max(250).default(25).describe(
    "Number of results (max 250)"
  ),
});

const getScreenerDef: ToolDefinition<z.infer<typeof screenerSchema>> = {
  name: "get_screener",
  title: "Get Screener",
  description: SCREENER_DESCRIPTION,
  schema: screenerSchema,
  handler: async ({ query, offset, size }) => {
    const equityQuery = convertToEquityQuery(
      query as Parameters<typeof convertToEquityQuery>[0]
    );
    return screenerService.runScreener(equityQuery, offset, size);
  },
};

const getEtfScreenerDef: ToolDefinition<z.infer<typeof screenerSchema>> = {
  name: "get_etf_screener",
  title: "Get ETF Screener",
  description: ETF_SCREENER_DESCRIPTION,
  schema: screenerSchema,
  handler: async ({ query, offset, size }) => {
    const equityQuery = convertToEquityQuery(
      query as Parameters<typeof convertToEquityQuery>[0]
    );
    return etfScreenerService.runScreener(equityQuery, offset, size);
  },
};

const peerGroupSchema = z.object({
  symbol: z.string().describe("Stock symbol"),
});

const getPeerGroupDef: ToolDefinition<z.infer<typeof peerGroupSchema>> = {
  name: "get_peer_group",
  title: "Get Peer Group",
  description:
    "Get peer companies for a stock. Returns trading_peers (correlated stocks) and business_peers (same sector, similar market cap). NYSE/NASDAQ only.",
  schema: peerGroupSchema,
  handler: async ({ symbol }) => peerGroupService.getPeerGroup(symbol),
};

const searchSymbolSchema = z.object({
  query: z.string().describe("Search query"),
  quotes_only: z
    .boolean()
    .default(false)
    .describe("Only return equity results"),
});

const searchSymbolDef: ToolDefinition<z.infer<typeof searchSymbolSchema>> = {
  name: "search_symbol",
  title: "Search Symbol",
  description: "Search for stock symbols.",
  schema: searchSymbolSchema,
  handler: async ({ query, quotes_only }) => searchSymbol(query, quotes_only),
};

export const STOCK_TOOLS: ReadonlyArray<ToolDefinition<unknown, unknown>> = [
  getStockDetailsDef as ToolDefinition<unknown, unknown>,
  getCompanyProfileDef as ToolDefinition<unknown, unknown>,
  getFinancialStatementsDef as ToolDefinition<unknown, unknown>,
  getScreenerDef as ToolDefinition<unknown, unknown>,
  getEtfScreenerDef as ToolDefinition<unknown, unknown>,
  getPeerGroupDef as ToolDefinition<unknown, unknown>,
  searchSymbolDef as ToolDefinition<unknown, unknown>,
];
