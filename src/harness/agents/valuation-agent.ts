import { z } from "zod";
import type { ZodType } from "zod";
import { BatchAgent } from "./base-agent.js";
import type { AgentContext } from "../core/types.js";
import { condenseMacroContextToString, extractArrayFromResponse } from "../core/utils.js";

const valuationBatchSchema = z.array(
    z.object({
        ticker: z.string(),
        current_price: z.number().nullable().optional(),
        valuation_score: z.number().nullable(),
        valuation_rating: z.string(),
        fair_value: z.object({
            composite_fair_value: z.number().nullable().optional(),
            upside_downside_pct: z.number().nullable().optional(),
            verdict: z.string(),
        }),
        methods_summary: z.object({
            peg_based: z.string().nullable().optional(),
            fcf_yield: z.string().nullable().optional(),
            relative_valuation: z.string().nullable().optional(),
            analyst_consensus: z.string().nullable().optional(),
        }).nullable().optional(),
        scenario_analysis: z.object({
            bull_case_price: z.number().nullable().optional(),
            base_case_price: z.number().nullable().optional(),
            bear_case_price: z.number().nullable().optional(),
            risk_reward_ratio: z.number().nullable().optional(),
        }).nullable().optional(),
        confidence: z.object({
            data_completeness: z.string(),
            confidence_level: z.string(),
        }),
        valuation_thesis: z.string(),
        key_valuation_risks: z.array(z.string()).nullable().optional(),
    })
);

export type ValuationResult = z.infer<typeof valuationBatchSchema>[number];

export class ValuationAgent extends BatchAgent {
    get name(): string {
        return "valuation";
    }

    getZodSchema(): ZodType {
        return valuationBatchSchema;
    }

    getSchemaName(): string {
        return "valuation_batch_results";
    }

    getSystemPromptFile(): string {
        return "valuation_agent.xml";
    }

    getAllowedTools(): string[] {
        return [
            "get_stock_details",
            "get_financial_statements",
            "get_analyst_recommendations",
            "get_company_profile",
            "get_peer_group",
        ];
    }

    getItemsToProcess(context: AgentContext): string[] {
        return context.tickers || [];
    }

    buildBatchPrompt(tickers: string[], context: AgentContext, batchNumber: number, totalBatches: number): string {
        const macroText = context.macroContext
            ? condenseMacroContextToString(context.macroContext)
            : "No macro context available";

        return `Determine fair value for ALL ${tickers.length} stocks.

**Batch ${batchNumber}/${totalBatches}**
**Macro**: ${macroText}
**Stocks**: ${tickers.join(", ")}

For each stock:
1. Call get_stock_details for current price and multiples
2. Call get_financial_statements for earnings and cash flow
3. Call get_analyst_recommendations for consensus targets
4. Apply PEG, FCF yield, relative valuation methods
5. Assign valuation_score (0-100) and rating (A/B/C)

Output JSON array for ALL ${tickers.length} stocks.`;
    }

    buildUserPrompt(_context: AgentContext): string {
        return "";
    }

    parseBatchResponse(rawResponse: string, _batchNumber: number): ValuationResult[] {
        const parsed = JSON.parse(rawResponse);
        return extractArrayFromResponse<ValuationResult>(parsed, "valuation");
    }

    parseResponse(rawResponse: string): ValuationResult[] {
        const parsed = JSON.parse(rawResponse);
        return extractArrayFromResponse<ValuationResult>(parsed, "valuation");
    }
}
