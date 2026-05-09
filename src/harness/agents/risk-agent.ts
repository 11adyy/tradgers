import { z } from "zod";
import type { ZodType } from "zod";
import { BatchAgent } from "./base-agent.js";
import type { AgentContext } from "../core/types.js";
import { extractArrayFromResponse } from "../core/utils.js";

const riskBatchSchema = z.array(
    z.object({
        ticker: z.string(),
        risk_score: z.number().nullable(),
        risk_tier: z.string(),
        investable: z.boolean(),
        max_position_pct: z.number().nullable(),
        risk_breakdown: z.object({
            market_volatility: z.string().nullable().optional(),
            financial_fragility: z.string().nullable().optional(),
            business_concentration: z.string().nullable().optional(),
            macro_sensitivity: z.string().nullable().optional(),
            special_risks: z.array(z.string()).nullable().optional(),
        }),
        downside_structure: z.object({
            key_support_level: z.number().nullable().optional(),
            downside_to_support_pct: z.number().nullable().optional(),
            stop_loss_required: z.boolean().nullable().optional(),
        }).nullable().optional(),
        risk_thesis: z.string(),
        key_red_flags: z.array(z.string()).nullable().optional(),
        risk_mitigants: z.array(z.string()).nullable().optional(),
        confidence: z.object({
            data_completeness: z.string(),
            confidence_level: z.string(),
        }),
    })
);

export type RiskResult = z.infer<typeof riskBatchSchema>[number];

export class RiskAgent extends BatchAgent {
    get name(): string {
        return "risk";
    }

    getZodSchema(): ZodType {
        return riskBatchSchema;
    }

    getSchemaName(): string {
        return "risk_batch_results";
    }

    getSystemPromptFile(): string {
        return "risk_agent.xml";
    }

    getAllowedTools(): string[] {
        return [
            "get_stock_details",
            "get_financial_statements",
            "get_company_profile",
            "get_short_interest",
            "get_technical_indicators",
            "get_support_resistance",
            "get_iv_analysis",
            "tavily_search",
        ];
    }

    getItemsToProcess(context: AgentContext): string[] {
        return context.tickers || [];
    }

    buildBatchPrompt(tickers: string[], _context: AgentContext, batchNumber: number, totalBatches: number): string {
        return `Assess risk for ALL ${tickers.length} stocks.

**Batch ${batchNumber}/${totalBatches}**
**Stocks**: ${tickers.join(", ")}

For each stock:
1. Call get_stock_details for volatility metrics
2. Call get_financial_statements for balance sheet risk
3. Call get_company_profile for business concentration
4. Call get_short_interest, get_support_resistance, get_iv_analysis
5. Assess market volatility, financial fragility, special risks
6. Assign risk_score (0-100, higher = riskier), risk_tier, max_position_pct

Output JSON array for ALL ${tickers.length} stocks.`;
    }

    buildUserPrompt(_context: AgentContext): string {
        return "";
    }

    parseBatchResponse(rawResponse: string, _batchNumber: number): RiskResult[] {
        const parsed = JSON.parse(rawResponse);
        return extractArrayFromResponse<RiskResult>(parsed, "risk");
    }

    parseResponse(rawResponse: string): RiskResult[] {
        const parsed = JSON.parse(rawResponse);
        return extractArrayFromResponse<RiskResult>(parsed, "risk");
    }
}
