/**
 * @fileoverview Tavily web search tool definitions.
 * Search, extract, crawl, map.
 */

import { z } from "zod";
import { tavilyService } from "@data/services/tavily";
import type { ToolDefinition } from "../types";

const searchSchema = z.object({
  query: z.string().describe("Search query"),
  search_depth: z
    .enum(["basic", "advanced"])
    .default("basic")
    .describe("Search depth"),
  topic: z
    .enum(["general", "news"])
    .default("general")
    .describe("Search topic category"),
  days: z.number().min(1).max(365).default(7).describe(
    "Days back for news results"
  ),
  time_range: z
    .enum(["day", "week", "month", "year", "d", "w", "m", "y"])
    .optional()
    .describe("Time range filter"),
  max_results: z.number().min(1).max(50).default(10).describe(
    "Maximum number of results"
  ),
  include_images: z.boolean().default(false).describe("Include images in results"),
  include_image_descriptions: z
    .boolean()
    .default(false)
    .describe("Include image descriptions"),
  include_raw_content: z
    .boolean()
    .default(false)
    .describe("Include raw HTML content"),
  include_domains: z
    .array(z.string())
    .default([])
    .describe("Only include results from these domains"),
  exclude_domains: z
    .array(z.string())
    .default([])
    .describe("Exclude results from these domains"),
  country: z.string().optional().describe("Country code to boost results from"),
});

const tavilySearchDef: ToolDefinition<z.infer<typeof searchSchema>> = {
  name: "tavily_search",
  title: "Tavily Search",
  description:
    "Search the web with AI-powered results. Returns relevant search results with content snippets.",
  schema: searchSchema,
  handler: async (args) => tavilyService.search(args),
};

const extractSchema = z.object({
  urls: z
    .array(z.string().url())
    .min(1)
    .max(10)
    .describe("URLs to extract content from"),
  extract_depth: z
    .enum(["basic", "advanced"])
    .default("basic")
    .describe("Extraction depth"),
  include_images: z.boolean().default(false).describe("Include extracted images"),
  format: z
    .enum(["markdown", "text"])
    .default("markdown")
    .describe("Output format"),
});

const tavilyExtractDef: ToolDefinition<z.infer<typeof extractSchema>> = {
  name: "tavily_extract",
  title: "Tavily Extract",
  description:
    "Extract content from URLs with advanced parsing. Returns cleaned webpage content.",
  schema: extractSchema,
  handler: async (args) => tavilyService.extract(args),
};

const crawlSchema = z.object({
  url: z.string().url().describe("Root URL to begin crawl"),
  max_depth: z.number().min(1).max(5).default(1).describe(
    "How far from base URL to explore"
  ),
  max_breadth: z.number().min(1).max(50).default(20).describe(
    "Links to follow per page level"
  ),
  limit: z.number().min(1).max(100).default(50).describe("Total pages to process"),
  instructions: z
    .string()
    .optional()
    .describe("Natural language guidance for crawler"),
  select_paths: z
    .array(z.string())
    .default([])
    .describe("Regex patterns for URL paths to include"),
  select_domains: z
    .array(z.string())
    .default([])
    .describe("Regex patterns for domains to include"),
  allow_external: z
    .boolean()
    .default(true)
    .describe("Include external links in results"),
  extract_depth: z
    .enum(["basic", "advanced"])
    .default("basic")
    .describe("Extraction depth for content"),
  format: z.enum(["markdown", "text"]).default("markdown").describe("Output format"),
});

const tavilyCrawlDef: ToolDefinition<z.infer<typeof crawlSchema>> = {
  name: "tavily_crawl",
  title: "Tavily Crawl",
  description:
    "Crawl a website starting from a base URL. Explores pages like a graph and extracts content.",
  schema: crawlSchema,
  handler: async (args) => tavilyService.crawl(args),
};

const mapSchema = z.object({
  url: z.string().url().describe("Root URL to map"),
  max_depth: z
    .number()
    .min(1)
    .max(5)
    .default(1)
    .describe("How far from base URL to explore"),
  max_breadth: z
    .number()
    .min(1)
    .max(50)
    .default(20)
    .describe("Links to follow per page level"),
  limit: z.number().min(1).max(100).default(50).describe(
    "Total links to process"
  ),
  instructions: z
    .string()
    .optional()
    .describe("Natural language guidance for mapping"),
  select_paths: z
    .array(z.string())
    .default([])
    .describe("Regex patterns for URL paths to include"),
  select_domains: z
    .array(z.string())
    .default([])
    .describe("Regex patterns for domains to include"),
  allow_external: z.boolean().default(true).describe("Include external links"),
});

const tavilyMapDef: ToolDefinition<z.infer<typeof mapSchema>> = {
  name: "tavily_map",
  title: "Tavily Map",
  description:
    "Create a URL map of a website. Returns structured list of discovered URLs without content.",
  schema: mapSchema,
  handler: async (args) => tavilyService.map(args),
};

export const TAVILY_TOOLS: ReadonlyArray<ToolDefinition<unknown, unknown>> = [
  tavilySearchDef as ToolDefinition<unknown, unknown>,
  tavilyExtractDef as ToolDefinition<unknown, unknown>,
  tavilyCrawlDef as ToolDefinition<unknown, unknown>,
  tavilyMapDef as ToolDefinition<unknown, unknown>,
];
