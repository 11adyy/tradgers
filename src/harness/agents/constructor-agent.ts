import { z } from "zod";
import type { ZodType } from "zod";
import { BaseAgent } from "./base-agent.js";
import type { AgentContext } from "../core/types.js";

const constructorSchema = z.object({
    constructor_timestamp: z.string(),
    construction_id: z.string(),
    portfolio_state_before: z.object({
        total_equity: z.number(),
        cash: z.number(),
        positions: z.array(z.unknown()),
    }),
    target_allocations: z.array(z.object({
        ticker: z.string(),
        target_weight_pct: z.number(),
        conviction: z.string(),
    })),
    trade_orders: z.array(z.object({
        order_sequence: z.number(),
        phase: z.string(),
        ticker: z.string(),
        side: z.string(),
        order_type: z.string(),
        sizing: z.object({
            method: z.string(),
            qty: z.number().nullable().optional(),
            notional: z.number().nullable().optional(),
        }),
        time_in_force: z.string(),
        rationale: z.string(),
        close_position: z.boolean().optional(),
    })),
    compliance_check: z.object({
        all_constraints_met: z.boolean(),
        violations: z.array(z.string()),
        warnings: z.array(z.string()),
    }),
    ready_for_execution: z.boolean(),
});

export type ConstructorResult = z.infer<typeof constructorSchema>;

export function parseConstructorResult(raw: string): ConstructorResult {
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(`Invalid constructor result JSON: ${message}`);
    }

    const result = constructorSchema.safeParse(parsed);
    if (!result.success) {
        const formatted = result.error.issues
            .slice(0, 3)
            .map((issue) => {
                const path = issue.path.length > 0 ? issue.path.join(".") : "<root>";
                return `${path}: ${issue.message}`;
            })
            .join("; ");
        throw new Error(`Invalid constructor result: ${formatted}`);
    }

    return result.data;
}

export class ConstructorAgent extends BaseAgent {
    get name(): string {
        return "constructor";
    }

    getZodSchema(): ZodType {
        return constructorSchema;
    }

    getSchemaName(): string {
        return "constructor_output";
    }

    getSystemPromptFile(): string {
        return "constructor_agent.xml";
    }

    getAllowedTools(): string[] {
        return [
            "get_portfolio_state",
            "get_stock_details",
            "calculate_portfolio_allocation",
            "calculate_trade_orders",
        ];
    }

    buildUserPrompt(context: AgentContext): string {
        return `Convert orchestrator recommendations into executable trade orders.

**EXECUTION SEQUENCE**:
1. Call get_portfolio_state FIRST to get real-time holdings
2. Validate orchestrator recommendations
3. Call calculate_portfolio_allocation with approved stocks and convictions
4. Review allocation output for constraint violations
5. Call calculate_trade_orders to generate exact orders
6. Validate order set (SELLs before BUYs)

**Orchestrator Output**:
${JSON.stringify(context.orchestratorRecommendations || {}, null, 2)}

**Macro Context**:
${context.macroContext || "Not available"}

CRITICAL: Do NOT calculate weights or order sizes manually. Delegate all math to the tools.

Output ONLY the JSON matching the schema.`;
    }

    parseResponse(rawResponse: string): ConstructorResult {
        return JSON.parse(rawResponse) as ConstructorResult;
    }
}
