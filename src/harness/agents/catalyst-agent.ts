import { z } from "zod";
import type { ZodType } from "zod";
import { BatchAgent } from "./base-agent.js";
import type { AgentContext } from "../core/types.js";
import { extractArrayFromResponse } from "../core/utils.js";

const catalystBatchSchema = z.array(
    z.object({
        ticker: z.string(),
        catalyst_score: z.number(),
        catalyst_rating: z.string(),
        event_risk: z.string(),
        primary_events: z.array(z.object({
            event_type: z.string(),
            event_date: z.string().optional(),
            days_away: z.number().nullable().optional(),
            binary: z.boolean().optional(),
            expected_impact: z.string(),
            confidence: z.string(),
        })).optional(),
        earnings_context: z.object({
            days_until_earnings: z.number().nullable().optional(),
            historical_behavior: z.string().optional(),
            implied_move_pct: z.number().nullable().optional(),
            assessment: z.string(),
        }).optional(),
        expectation_analysis: z.object({
            analyst_positioning: z.string(),
            iv_percentile: z.number().nullable().optional(),
            asymmetry: z.string(),
        }).optional(),
        timing_recommendation: z.object({
            action: z.string(),
            position_sizing: z.string(),
            rationale: z.string(),
        }),
        thesis_summary: z.string(),
        data_quality: z.object({
            data_completeness: z.string(),
            confidence_in_analysis: z.string(),
        }),
    })
);

export type CatalystResult = z.infer<typeof catalystBatchSchema>[number];

export class CatalystAgent extends BatchAgent {
    get name(): string {
        return "catalyst";
    }

    getZodSchema(): ZodType {
        return catalystBatchSchema;
    }

    getSchemaName(): string {
        return "catalyst_batch_results";
    }

    getSystemPromptFile(): string {
        return "catalyst_agent.xml";
    }

    getAllowedTools(): string[] {
        return [
            "get_next_earnings",
            "get_analyst_recommendations",
            "get_stock_news",
            "get_iv_analysis",
            "tavily_search",
        ];
    }

    getItemsToProcess(context: AgentContext): string[] {
        return context.tickers || [];
    }

    buildBatchPrompt(tickers: string[], _context: AgentContext, batchNumber: number, totalBatches: number): string {
        return `Identify catalysts and event risk for ALL ${tickers.length} stocks.

**Batch ${batchNumber}/${totalBatches}**
**Stocks**: ${tickers.join(", ")}

For each stock:
1. Call get_next_earnings for upcoming earnings date
2. Call get_analyst_recommendations for recent rating changes
3. Call get_stock_news for recent catalysts
4. Call get_iv_analysis for options-implied expectations
5. Assess earnings setup and catalyst quality
6. Assign catalyst_score (0-100) and rating (A/B/C)

Output JSON array for ALL ${tickers.length} stocks.`;
    }

    buildUserPrompt(_context: AgentContext): string {
        return "";
    }

    parseBatchResponse(rawResponse: string, _batchNumber: number): CatalystResult[] {
        const parsed = JSON.parse(rawResponse);
        return extractArrayFromResponse<CatalystResult>(parsed, "catalyst");
    }

    parseResponse(rawResponse: string): CatalystResult[] {
        const parsed = JSON.parse(rawResponse);
        return extractArrayFromResponse<CatalystResult>(parsed, "catalyst");
    }
}
