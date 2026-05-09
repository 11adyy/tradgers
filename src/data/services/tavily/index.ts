/**
 * @fileoverview Tavily AI search service.
 * Provides methods for web search, content extraction, crawling, and URL mapping.
 * Wraps Tavily's AI-powered search capabilities.
 */

import {
  tavilyClient,
  type TavilySearchParams,
  type TavilySearchResponse,
  type TavilyExtractParams,
  type TavilyExtractResponse,
  type TavilyCrawlParams,
  type TavilyCrawlResponse,
  type TavilyMapParams,
  type TavilyMapResponse,
} from "../../clients/tavily";

export class TavilyService {
  async search(params: TavilySearchParams): Promise<TavilySearchResponse> {
    return tavilyClient.search(params);
  }

  async extract(params: TavilyExtractParams): Promise<TavilyExtractResponse> {
    return tavilyClient.extract(params);
  }

  async crawl(params: TavilyCrawlParams): Promise<TavilyCrawlResponse> {
    return tavilyClient.crawl(params);
  }

  async map(params: TavilyMapParams): Promise<TavilyMapResponse> {
    return tavilyClient.map(params);
  }
}

export const tavilyService = new TavilyService();
