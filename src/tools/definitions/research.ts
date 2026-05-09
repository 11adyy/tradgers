/**
 * @fileoverview Research tool definitions.
 * News (Yahoo + Alpaca merged), analyst ratings, insider activity, institutional ownership.
 */

import { z } from "zod";
import {
  getNews,
  getAnalystRatings,
  getInsiderActivity,
  getInstitutionalOwnership,
} from "@data/services/yahoo";
import { alpacaClient } from "@data/clients/alpaca";
import { runBatch } from "../batch";
import type { ToolDefinition } from "../types";

const stockNewsSchema = z.object({
  symbols: z
    .array(z.string())
    .min(1)
    .max(50)
    .describe("Stock symbols (up to 50)"),
});

interface NewsArticle {
  title: string;
  publisher: string;
  published_at: string;
  summary?: string;
  source: string;
}

const getStockNewsDef: ToolDefinition<z.infer<typeof stockNewsSchema>> = {
  name: "get_stock_news",
  title: "Get Stock News",
  description:
    "Get the 20 most recent news articles for multiple symbols from Yahoo and Alpaca.",
  schema: stockNewsSchema,
  handler: async ({ symbols }) => {
    const articlesPerSymbol = 20;
    return runBatch(symbols, async (symbol) => {
      const [yahooResult, alpacaArticles] = await Promise.all([
        getNews(symbol, articlesPerSymbol * 2),
        alpacaClient.getStockNews([symbol], articlesPerSymbol * 2),
      ]);

      const yahooArticles: NewsArticle[] = (yahooResult?.articles || []).map(
        (a) => ({
          title: a.title,
          publisher: a.publisher,
          published_at: a.published_at,
          source: "yahoo",
        })
      );

      const alpacaConverted: NewsArticle[] = alpacaArticles.map((a) => ({
        title: a.headline,
        publisher: a.source,
        published_at: a.created_at,
        summary: a.summary,
        source: "alpaca",
      }));

      const combined = [...yahooArticles, ...alpacaConverted];
      const sorted = [...combined].sort(
        (a, b) =>
          new Date(b.published_at).getTime() -
          new Date(a.published_at).getTime()
      );

      return { symbol, articles: sorted.slice(0, articlesPerSymbol) };
    });
  },
};

const symbolsSchema = z.object({
  symbols: z
    .array(z.string())
    .min(1)
    .max(100)
    .describe("Stock symbols (up to 100)"),
});

const getAnalystRatingsDef: ToolDefinition<z.infer<typeof symbolsSchema>> = {
  name: "get_analyst_recommendations",
  title: "Get Analyst Recommendations",
  description:
    "Get analyst ratings and recommendations for multiple symbols.",
  schema: symbolsSchema,
  handler: async ({ symbols }) =>
    runBatch(symbols, (symbol) => getAnalystRatings(symbol, 20)),
};

const getInsiderActivityDef: ToolDefinition<z.infer<typeof symbolsSchema>> = {
  name: "get_insider_activity",
  title: "Get Insider Activity",
  description: "Get insider trading activity for multiple symbols.",
  schema: symbolsSchema,
  handler: async ({ symbols }) =>
    runBatch(symbols, (symbol) => getInsiderActivity(symbol, 25)),
};

const getInstitutionalOwnershipDef: ToolDefinition<
  z.infer<typeof symbolsSchema>
> = {
  name: "get_institutional_ownership",
  title: "Get Institutional Ownership",
  description: "Get institutional ownership data for multiple symbols.",
  schema: symbolsSchema,
  handler: async ({ symbols }) =>
    runBatch(symbols, (symbol) => getInstitutionalOwnership(symbol, 10)),
};

export const RESEARCH_TOOLS: ReadonlyArray<ToolDefinition<unknown, unknown>> = [
  getStockNewsDef as ToolDefinition<unknown, unknown>,
  getAnalystRatingsDef as ToolDefinition<unknown, unknown>,
  getInsiderActivityDef as ToolDefinition<unknown, unknown>,
  getInstitutionalOwnershipDef as ToolDefinition<unknown, unknown>,
];
