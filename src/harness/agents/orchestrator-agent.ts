import { z } from "zod";
import type { ZodType } from "zod";
import { BaseAgent } from "./base-agent.js";
import type { AgentContext } from "../core/types.js";

const orchestratorSchema = z.object({
    orchestrator_timestamp: z.string(),
    analysis_id: z.string(),
    context_summary: z.object({
        regime: z.string(),
        regime_confidence: z.number().nullable(),
        circuit_breaker_status: z.string(),
    }),
    new_stock_recommendations: z.array(z.object({
        rank: z.number(),
        ticker: z.string(),
        sector: z.string().nullable().optional(),
        cluster: z.string(),
        component_scores: z.object({
            fundamental: z.number().nullable(),
            valuation: z.number().nullable(),
            technical: z.number().nullable(),
            sentiment: z.number().nullable(),
            catalyst: z.number().nullable(),
            risk: z.number().nullable(),
        }),
        base_composite_score: z.number().nullable(),
        final_composite_score: z.number().nullable(),
        rating: z.string(),
        conviction: z.string(),
        recommended_weight_pct: z.number().nullable(),
        max_weight_allowed_pct: z.number().nullable(),
        entry_timing: z.string(),
        stop_loss_level: z.number().nullable().optional(),
        target_price: z.number().nullable().optional(),
        thesis_summary: z.string(),
        key_risks: z.array(z.string()).nullable().optional(),
    })),
    portfolio_action_plan: z.array(z.object({
        ticker: z.string(),
        action: z.string(),
        rule_triggered: z.string(),
        rationale: z.string(),
    })),
    cash_allocation: z.object({
        recommended_cash_pct: z.number().nullable(),
        recommended_invested_pct: z.number().nullable(),
    }),
    handoff_to_constructor: z.object({
        ready_for_construction: z.boolean(),
        buy_list: z.array(z.string()),
        sell_list: z.array(z.string()),
        trim_list: z.array(z.object({
            ticker: z.string(),
            trim_pct: z.number().nullable(),
        })),
        notes: z.string(),
    }),
    orchestrator_notes: z.object({
        key_themes: z.array(z.string()).nullable().optional(),
        concerns: z.array(z.string()).nullable().optional(),
        confidence_in_recommendations: z.string(),
    }),
});

export type OrchestratorResult = z.infer<typeof orchestratorSchema>;

export class OrchestratorAgent extends BaseAgent {
    get name(): string {
        return "orchestrator";
    }

    getZodSchema(): ZodType {
        return orchestratorSchema;
    }

    getSchemaName(): string {
        return "orchestrator_output";
    }

    getSystemPromptFile(): string {
        return "orchestrator_agent.xml";
    }

    getAllowedTools(): string[] {
        return [];
    }

    buildUserPrompt(context: AgentContext): string {
        return `Synthesize all agent outputs into final portfolio recommendations.

**Macro Context**:
${context.macroContext || "Not available"}

**Fundamental Results**:
${JSON.stringify(context.fundamentalResults || [], null, 2)}

**Valuation Results**:
${JSON.stringify(context.valuationResults || [], null, 2)}

**Technical Results**:
${JSON.stringify(context.technicalResults || [], null, 2)}

**Sentiment Results**:
${JSON.stringify(context.sentimentResults || [], null, 2)}

**Catalyst Results**:
${JSON.stringify(context.catalystResults || [], null, 2)}

**Risk Results**:
${JSON.stringify(context.riskResults || [], null, 2)}

**Current Portfolio**:
${JSON.stringify(context.positions || [], null, 2)}

Apply scoring formula:
Score = Fundamental×0.20 + Valuation×0.20 + Technical×0.15 + Sentiment×0.10 + Catalyst×0.15 + (100−Risk)×0.20

Output ONLY the JSON matching the schema.`;
    }

    parseResponse(rawResponse: string): OrchestratorResult {
        return JSON.parse(rawResponse) as OrchestratorResult;
    }
}
