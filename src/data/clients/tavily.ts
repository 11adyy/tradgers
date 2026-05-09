/**
 * @fileoverview Tavily AI search API client.
 * Provides methods for web search, content extraction, crawling, and URL mapping.
 * Uses Tavily's AI-powered search capabilities.
 */

import { getConfig } from "../config";
import { tavilyHttpClient } from "../http/resilient-client";
import { APIError } from "../errors";

const TAVILY_API_URL = "https://api.tavily.com";

export interface TavilySearchParams {
  query: string;
  search_depth?: "basic" | "advanced";
  topic?: "general" | "news";
  days?: number;
  time_range?: "day" | "week" | "month" | "year" | "d" | "w" | "m" | "y";
  max_results?: number;
  include_images?: boolean;
  include_image_descriptions?: boolean;
  include_raw_content?: boolean;
  include_domains?: string[];
  exclude_domains?: string[];
  country?: string;
}

export interface TavilySearchResult {
  title: string;
  url: string;
  content: string;
  score: number;
  published_date?: string;
  raw_content?: string;
}

export interface TavilySearchResponse {
  query: string;
  answer?: string;
  results: TavilySearchResult[];
  images?: Array<{ url: string; description?: string }>;
  response_time: number;
}

export interface TavilyExtractParams {
  urls: string[];
  extract_depth?: "basic" | "advanced";
  include_images?: boolean;
  format?: "markdown" | "text";
}

export interface TavilyExtractResult {
  url: string;
  raw_content: string;
  images?: string[];
}

export interface TavilyExtractResponse {
  results: TavilyExtractResult[];
  failed_results?: Array<{ url: string; error: string }>;
}

export interface TavilyCrawlParams {
  url: string;
  max_depth?: number;
  max_breadth?: number;
  limit?: number;
  instructions?: string;
  select_paths?: string[];
  select_domains?: string[];
  allow_external?: boolean;
  extract_depth?: "basic" | "advanced";
  format?: "markdown" | "text";
}

export interface TavilyCrawlResult {
  url: string;
  raw_content: string;
}

export interface TavilyCrawlResponse {
  base_url: string;
  results: TavilyCrawlResult[];
  response_time: number;
}

export interface TavilyMapParams {
  url: string;
  max_depth?: number;
  max_breadth?: number;
  limit?: number;
  instructions?: string;
  select_paths?: string[];
  select_domains?: string[];
  allow_external?: boolean;
}

export interface TavilyMapResponse {
  base_url: string;
  urls: string[];
  response_time: number;
}

export class TavilyClient {
  private async fetch<T, P extends object>(
    endpoint: string,
    params: P
  ): Promise<T> {
    const config = getConfig();
    const url = `${TAVILY_API_URL}${endpoint}`;

    try {
      return await tavilyHttpClient.fetch<T>(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.TAVILY_API_KEY}`,
        },
        body: JSON.stringify(params),
      });
    } catch (error) {
      throw new APIError(
        `Tavily API error: ${error instanceof Error ? error.message : "Unknown error"}`,
        "Tavily",
        error instanceof APIError ? error.statusCode : 500
      );
    }
  }

  async search(params: TavilySearchParams): Promise<TavilySearchResponse> {
    return this.fetch<TavilySearchResponse, TavilySearchParams>(
      "/search",
      params
    );
  }

  async extract(params: TavilyExtractParams): Promise<TavilyExtractResponse> {
    return this.fetch<TavilyExtractResponse, TavilyExtractParams>(
      "/extract",
      params
    );
  }

  async crawl(params: TavilyCrawlParams): Promise<TavilyCrawlResponse> {
    return this.fetch<TavilyCrawlResponse, TavilyCrawlParams>("/crawl", params);
  }

  async map(params: TavilyMapParams): Promise<TavilyMapResponse> {
    return this.fetch<TavilyMapResponse, TavilyMapParams>("/map", params);
  }
}

export const tavilyClient = new TavilyClient();
