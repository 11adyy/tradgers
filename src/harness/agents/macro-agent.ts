import { z } from "zod";
import type { ZodType } from "zod";
import { BaseAgent } from "./base-agent.js";
import type { AgentContext } from "../core/types.js";

const macroSchema = z.object({
    analysis_timestamp: z.string(),
    data_as_of: z.string().nullable().optional(),
    data_completeness: z.string().nullable().optional(),
    regime: z.object({
        primary: z.object({
            classification: z.string(),
            score: z.number().nullable().optional(),
            weight: z.number().nullable().optional(),
        }),
        secondary: z.object({
            classification: z.string(),
            score: z.number().nullable().optional(),
            weight: z.number().nullable().optional(),
        }).nullable().optional(),
        confidence: z.number().nullable().optional(),
        confidence_level: z.string().nullable().optional(),
        primary_drivers: z.array(z.string()).nullable().optional(),
        contradicting_signals: z.array(z.string()).nullable().optional(),
    }),
    risk_assessment: z.object({
        overall_risk_level: z.number().nullable(),
        risk_tier: z.string(),
        key_risks: z.array(z.string()).nullable().optional(),
    }),
    sector_guidance: z.object({
        favored_sectors: z.array(z.object({
            sector: z.string(),
            conviction: z.string().nullable().optional(),
            rationale: z.string().nullable().optional(),
        })),
        neutral_sectors: z.array(z.string()).nullable().optional(),
        avoided_sectors: z.array(z.object({
            sector: z.string(),
            conviction: z.string().nullable().optional(),
            rationale: z.string().nullable().optional(),
        })).nullable().optional(),
    }),
    capital_deployment: z.object({
        recommended_cash_pct: z.number().nullable(),
        recommended_invested_pct: z.number().nullable(),
        deployment_stance: z.string(),
        position_size_modifier: z.number().nullable().optional(),
        rationale: z.string().nullable().optional(),
    }),
    event_risks: z.object({
        high_impact_events: z.array(z.object({
            event: z.string(),
            date: z.string(),
            potential_impact: z.string(),
        })).nullable().optional(),
    }).nullable().optional(),
    market_news_impact: z.object({
        headline_drivers: z.array(z.object({
            category: z.string().nullable().optional(),
            headline: z.string(),
            source: z.string().nullable().optional(),
            market_relevance: z.string().nullable().optional(),
            affected_assets: z.array(z.string()).nullable().optional(),
            interpretation: z.string().nullable().optional(),
        })).nullable().optional(),
        net_bias: z.string().nullable().optional(),
    }).nullable().optional(),
    cross_asset_signals: z.object({
        dollar_trend: z.string().nullable().optional(),
        commodity_signal: z.string().nullable().optional(),
        yield_curve_shape: z.string().nullable().optional(),
        interpretation: z.string().nullable().optional(),
    }).nullable().optional(),
    screener_directives: z.object({
        primary_screen_focus: z.string().nullable().optional(),
        beta_preference: z.string().nullable().optional(),
        growth_vs_value: z.string().nullable().optional(),
        sectors_to_overweight: z.array(z.string()).nullable().optional(),
        sectors_to_exclude: z.array(z.string()).nullable().optional(),
        special_instructions: z.string().nullable().optional(),
    }).nullable().optional(),
    summary: z.object({
        one_liner: z.string(),
        positioning_recommendation: z.string().nullable().optional(),
        key_watchpoints: z.array(z.string()).nullable().optional(),
    }),
});

export type MacroAnalysisResult = z.infer<typeof macroSchema>;

export class MacroAgent extends BaseAgent {
    get name(): string {
        return "macro";
    }

    getZodSchema(): ZodType {
        return macroSchema;
    }

    getSchemaName(): string {
        return "macro_analysis";
    }

    getSystemPromptFile(): string {
        return "macro_agent.xml";
    }

    getAllowedTools(): string[] {
        return [
            "get_market_indices",
            "get_sector_performance",
            "get_interest_rates",
            "get_commodity_currency_data",
            "get_economic_calendar",
            "tavily_search",
        ];
    }

    buildUserPrompt(_context: AgentContext): string {
        return `Analyze current macro market conditions and provide regime classification with actionable guidance.

Execute the following:
1. Call get_market_indices to assess equity market levels and trends
2. Call get_sector_performance to identify sector rotation
3. Call get_interest_rates to assess monetary policy environment
4. Call get_commodity_currency_data for cross-asset signals
5. Call get_economic_calendar for upcoming risk events
6. Use tavily_search for market-moving news (geopolitical, policy, macro)

Output ONLY the JSON matching the schema. No commentary.`;
    }

    parseResponse(rawResponse: string): MacroAnalysisResult {
        return JSON.parse(rawResponse) as MacroAnalysisResult;
    }
}
