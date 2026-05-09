import { z } from "zod";
import type { ZodType } from "zod";
import { BatchAgent } from "./base-agent.js";
import type { AgentContext } from "../core/types.js";
import { condenseMacroContextToString, extractArrayFromResponse } from "../core/utils.js";

const fundamentalBatchSchema = z.array(
    z.object({
        ticker: z.string(),
        fundamental_score: z.number().nullable(),
        fundamental_rating: z.string(),
        moat_summary: z.string().nullable().optional(),
        financial_strength_summary: z.string().nullable().optional(),
        profitability_summary: z.string().nullable().optional(),
        growth_quality_summary: z.string().nullable().optional(),
        management_alignment_summary: z.string().nullable().optional(),
        key_strengths: z.array(z.string()).nullable().optional(),
        key_risks: z.array(z.string()).nullable().optional(),
        red_flags: z.array(z.string()).nullable().optional(),
        fundamental_verdict: z.string(),
        confidence: z.string(),
    })
);

export type FundamentalResult = z.infer<typeof fundamentalBatchSchema>[number];

export class FundamentalAgent extends BatchAgent {
    get name(): string {
        return "fundamental";
    }

    getZodSchema(): ZodType {
        return fundamentalBatchSchema;
    }

    getSchemaName(): string {
        return "fundamental_batch_results";
    }

    getSystemPromptFile(): string {
        return "fundamental_agent.xml";
    }

    getAllowedTools(): string[] {
        return [
            "get_financial_statements",
            "get_company_profile",
            "get_stock_details",
            "get_insider_activity",
            "get_institutional_ownership",
            "tavily_search",
        ];
    }

    getItemsToProcess(context: AgentContext): string[] {
        const candidateTickers = context.candidates?.map(c => c.ticker) || [];
        const positionTickers = context.positions?.map(p => p.symbol) || [];
        return [...new Set([...candidateTickers, ...positionTickers])].filter(Boolean) as string[];
    }

    buildBatchPrompt(tickers: string[], context: AgentContext, batchNumber: number, totalBatches: number): string {
        const macroText = context.macroContext
            ? condenseMacroContextToString(context.macroContext)
            : "No macro context available";

        const positionsInBatch = context.positions?.filter(p => tickers.includes(p.symbol)) || [];
        const positionsText = positionsInBatch.length > 0
            ? `Current positions in this batch: ${JSON.stringify(positionsInBatch)}`
            : "No current positions in this batch";

        return `Analyze ALL ${tickers.length} stocks for fundamental quality.

**Batch ${batchNumber}/${totalBatches}**
**Macro**: ${macroText}
**Stocks**: ${tickers.join(", ")}
**${positionsText}**

For each stock:
1. Call get_financial_statements for income, balance sheet, cash flow
2. Call get_company_profile for business model
3. Assess moat, financial strength, profitability, growth quality
4. Assign fundamental_score (0-100) and rating (A/B/C)

Output JSON array for ALL ${tickers.length} stocks.`;
    }

    buildUserPrompt(_context: AgentContext): string {
        return "";
    }

    parseBatchResponse(rawResponse: string, _batchNumber: number): FundamentalResult[] {
        const parsed = JSON.parse(rawResponse);
        return extractArrayFromResponse<FundamentalResult>(parsed, "fundamental");
    }

    parseResponse(rawResponse: string): FundamentalResult[] {
        const parsed = JSON.parse(rawResponse);
        return extractArrayFromResponse<FundamentalResult>(parsed, "fundamental");
    }
}
