import { z } from "zod";
import type { ZodType } from "zod";
import { BatchAgent } from "./base-agent.js";
import type { AgentContext } from "../core/types.js";
import { extractArrayFromResponse } from "../core/utils.js";

const technicalBatchSchema = z.array(
    z.object({
        ticker: z.string(),
        technical_score: z.number(),
        technical_rating: z.string(),
        trend: z.string(),
        momentum: z.string(),
        relative_strength_vs_spy: z.string(),
        execution_signal: z.string(),
        key_levels: z.object({
            support: z.number().nullable().optional(),
            resistance: z.number().nullable().optional(),
        }).optional(),
        volatility_context: z.object({
            short_interest_risk: z.string().optional(),
            iv_percentile: z.number().nullable().optional(),
        }).optional(),
        thesis_summary: z.string(),
        data_quality: z.object({
            data_completeness: z.string(),
            confidence: z.string(),
        }),
    })
);

export type TechnicalResult = z.infer<typeof technicalBatchSchema>[number];

export class TechnicalAgent extends BatchAgent {
    get name(): string {
        return "technical";
    }

    getZodSchema(): ZodType {
        return technicalBatchSchema;
    }

    getSchemaName(): string {
        return "technical_batch_results";
    }

    getSystemPromptFile(): string {
        return "technical_agent.xml";
    }

    getAllowedTools(): string[] {
        return [
            "get_technical_indicators",
            "get_stock_momentum",
            "get_support_resistance",
            "get_short_interest",
            "get_iv_analysis",
        ];
    }

    getItemsToProcess(context: AgentContext): string[] {
        return context.tickers || [];
    }

    buildBatchPrompt(tickers: string[], _context: AgentContext, batchNumber: number, totalBatches: number): string {
        return `Analyze technical setup for ALL ${tickers.length} stocks.

**Batch ${batchNumber}/${totalBatches}**
**Stocks**: ${tickers.join(", ")}

For each stock:
1. Call get_technical_indicators for trend, momentum, RSI, MACD
2. Call get_stock_momentum for relative strength vs SPY
3. Call get_support_resistance for key levels
4. Call get_short_interest and get_iv_analysis for volatility context
5. Assign technical_score (0-100), rating (A/B/C), execution_signal

Output JSON array for ALL ${tickers.length} stocks.`;
    }

    buildUserPrompt(_context: AgentContext): string {
        return "";
    }

    parseBatchResponse(rawResponse: string, _batchNumber: number): TechnicalResult[] {
        const parsed = JSON.parse(rawResponse);
        return extractArrayFromResponse<TechnicalResult>(parsed, "technical");
    }

    parseResponse(rawResponse: string): TechnicalResult[] {
        const parsed = JSON.parse(rawResponse);
        return extractArrayFromResponse<TechnicalResult>(parsed, "technical");
    }
}
