import { z } from "zod";
import type { ZodType } from "zod";
import { BaseAgent } from "./base-agent.js";
import { DEFAULT_GENERATION_CONFIG, type AgentContext, type GenerationConfig } from "../core/types.js";
import { condenseMacroContextToString } from "../core/utils.js";

const screenerSchema = z.object({
    screening_timestamp: z.string(),
    screening_summary: z.object({
        total_screener_queries_run: z.number().nullable(),
        total_unique_stocks_considered: z.number().nullable(),
        final_candidates: z.number().nullable(),
        selection_philosophy: z.string(),
    }),
    candidates: z.array(z.object({
        rank: z.number(),
        ticker: z.string(),
        company_name: z.string(),
        sector: z.string().nullable().optional(),
        market_cap_billions: z.number().nullable(),
        avg_daily_volume_millions: z.number().nullable(),
        screens_passed: z.number().nullable(),
        why_it_survived: z.string(),
    })),
    next_step: z.string(),
});

export type ScreenerResult = z.infer<typeof screenerSchema>;

export class ScreenerAgent extends BaseAgent {
    get name(): string {
        return "screener";
    }

    getZodSchema(): ZodType {
        return screenerSchema;
    }

    getSchemaName(): string {
        return "screener_results";
    }

    getSystemPromptFile(): string {
        return "screener_agent.xml";
    }

    getAllowedTools(): string[] {
        return ["get_screener"];
    }

    protected getGenerationConfig(): GenerationConfig {
        return {
            ...DEFAULT_GENERATION_CONFIG,
            maxRetries: 5,
        };
    }

    buildUserPrompt(context: AgentContext): string {
        const macroText = context.macroContext
            ? condenseMacroContextToString(context.macroContext)
            : "No macro context available";

        return `You are the Equity Scout. Identify 25-30 high-quality, liquid equities for capital deployment.

**Macro Context**:
${macroText}

**Instructions**:
1. Run 4-10 screener queries using get_screener
2. Each query must combine multiple criteria (valuation + profitability, growth + balance sheet, etc.)
3. Apply baseline filters: Market cap >= $1B, ADV >= $5M, NYSE or NASDAQ only
4. Prefer stocks appearing in multiple screens
5. Final list: 25-30 candidates ranked by robustness

Output ONLY the JSON matching the schema. No commentary.`;
    }

    parseResponse(rawResponse: string): ScreenerResult {
        return JSON.parse(rawResponse) as ScreenerResult;
    }
}
