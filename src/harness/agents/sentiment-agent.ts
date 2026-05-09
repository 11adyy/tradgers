import { z } from "zod";
import type { ZodType } from "zod";
import { BatchAgent } from "./base-agent.js";
import type { AgentContext } from "../core/types.js";
import { extractArrayFromResponse } from "../core/utils.js";

const sentimentBatchSchema = z.array(
    z.object({
        ticker: z.string(),
        sentiment_score: z.number().nullable(),
        sentiment_rating: z.string(),
        sentiment_profile: z.object({
            direction: z.string(),
            momentum: z.string(),
            crowding: z.string(),
        }),
        smart_money: z.object({
            institutional_flow: z.string().nullable().optional(),
            insider_activity: z.string().nullable().optional(),
        }).nullable().optional(),
        analyst_behavior: z.object({
            trend: z.string().nullable().optional(),
            confidence: z.string().nullable().optional(),
        }).nullable().optional(),
        options_positioning: z.object({
            put_call_signal: z.string().nullable().optional(),
            iv_context: z.string().nullable().optional(),
        }).nullable().optional(),
        news_narrative: z.object({
            tone: z.string().nullable().optional(),
            dominant_themes: z.array(z.string()).nullable().optional(),
            material_concerns: z.array(z.string()).nullable().optional(),
        }).nullable().optional(),
        sentiment_thesis: z.string(),
        sentiment_risks: z.array(z.string()).nullable().optional(),
        sentiment_catalysts: z.array(z.string()).nullable().optional(),
        confidence: z.object({
            data_completeness: z.string(),
            confidence_level: z.string(),
        }),
    })
);

export type SentimentResult = z.infer<typeof sentimentBatchSchema>[number];

export class SentimentAgent extends BatchAgent {
    get name(): string {
        return "sentiment";
    }

    getZodSchema(): ZodType {
        return sentimentBatchSchema;
    }

    getSchemaName(): string {
        return "sentiment_batch_results";
    }

    getSystemPromptFile(): string {
        return "sentiment_agent.xml";
    }

    getAllowedTools(): string[] {
        return [
            "get_stock_news",
            "get_analyst_recommendations",
            "get_insider_activity",
            "get_institutional_ownership",
            "get_put_call_ratio",
            "get_iv_analysis",
            "tavily_search",
        ];
    }

    getItemsToProcess(context: AgentContext): string[] {
        return context.tickers || [];
    }

    buildBatchPrompt(tickers: string[], _context: AgentContext, batchNumber: number, totalBatches: number): string {
        return `Assess market sentiment for ALL ${tickers.length} stocks.

**Batch ${batchNumber}/${totalBatches}**
**Stocks**: ${tickers.join(", ")}

For each stock:
1. Call get_stock_news for recent headlines
2. Call get_analyst_recommendations for analyst sentiment
3. Call get_insider_activity and get_institutional_ownership for smart money
4. Call get_put_call_ratio and get_iv_analysis for options positioning
5. Assign sentiment_score (0-100) and rating (A/B/C)

Output JSON array for ALL ${tickers.length} stocks.`;
    }

    buildUserPrompt(_context: AgentContext): string {
        return "";
    }

    parseBatchResponse(rawResponse: string, _batchNumber: number): SentimentResult[] {
        const parsed = JSON.parse(rawResponse);
        return extractArrayFromResponse<SentimentResult>(parsed, "sentiment");
    }

    parseResponse(rawResponse: string): SentimentResult[] {
        const parsed = JSON.parse(rawResponse);
        return extractArrayFromResponse<SentimentResult>(parsed, "sentiment");
    }
}
