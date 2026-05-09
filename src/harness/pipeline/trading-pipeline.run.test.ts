import { describe, test, expect, afterEach } from "bun:test";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { TradingPipeline } from "./trading-pipeline";
import { FakeProvider, makeMockRegistry } from "../agents/test-utils";

const tmpDirs: string[] = [];

function makeTmpResultsDir(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "irok-pipeline-"));
    tmpDirs.push(dir);
    return dir;
}

afterEach(() => {
    while (tmpDirs.length) {
        const dir = tmpDirs.pop()!;
        try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ }
    }
});

const macroFixture = {
    analysis_timestamp: "2026-05-08T00:00:00Z",
    regime: {
        primary: { classification: "expansion" },
    },
    risk_assessment: { overall_risk_level: 3, risk_tier: "moderate" },
    sector_guidance: { favored_sectors: [{ sector: "Technology" }] },
    capital_deployment: {
        recommended_cash_pct: 20,
        recommended_invested_pct: 80,
        deployment_stance: "constructive",
    },
    summary: { one_liner: "Constructive market regime" },
};

const screenerFixture = {
    screening_timestamp: "2026-05-08T00:00:00Z",
    screening_summary: {
        total_screener_queries_run: 1,
        total_unique_stocks_considered: 1,
        final_candidates: 1,
        selection_philosophy: "test",
    },
    candidates: [{
        rank: 1,
        ticker: "AAPL",
        company_name: "Apple Inc.",
        sector: "Technology",
        market_cap_billions: 3000,
        avg_daily_volume_millions: 50,
        screens_passed: 4,
        why_it_survived: "test",
    }],
    next_step: "analyze",
};

const fundamentalFixture = [{
    ticker: "AAPL",
    fundamental_score: 80,
    fundamental_rating: "A",
    fundamental_verdict: "BUY",
    confidence: "HIGH",
}];

const valuationFixture = [{
    ticker: "AAPL",
    valuation_score: 70,
    valuation_rating: "B",
    fair_value: { verdict: "fair" },
    confidence: { data_completeness: "high", confidence_level: "high" },
    valuation_thesis: "fair",
}];

const technicalFixture = [{
    ticker: "AAPL",
    technical_score: 75,
    technical_rating: "B",
    trend: "uptrend",
    momentum: "positive",
    relative_strength_vs_spy: "leading",
    execution_signal: "BUY",
    thesis_summary: "uptrend continues",
    data_quality: { data_completeness: "high", confidence: "high" },
}];

const sentimentFixture = [{
    ticker: "AAPL",
    sentiment_score: 70,
    sentiment_rating: "B",
    sentiment_profile: { direction: "positive", momentum: "rising", crowding: "moderate" },
    sentiment_thesis: "positive",
    confidence: { data_completeness: "high", confidence_level: "high" },
}];

const catalystFixture = [{
    ticker: "AAPL",
    catalyst_score: 60,
    catalyst_rating: "B",
    event_risk: "moderate",
    timing_recommendation: { action: "hold", position_sizing: "normal", rationale: "no near events" },
    thesis_summary: "calm",
    data_quality: { data_completeness: "high", confidence_in_analysis: "high" },
}];

const riskFixture = [{
    ticker: "AAPL",
    risk_score: 30,
    risk_tier: "low",
    investable: true,
    max_position_pct: 5,
    risk_breakdown: {},
    risk_thesis: "low risk",
    confidence: { data_completeness: "high", confidence_level: "high" },
}];

const orchestratorFixture = {
    orchestrator_timestamp: "2026-05-08T00:00:00Z",
    analysis_id: "orch-1",
    context_summary: { regime: "expansion", regime_confidence: 0.8, circuit_breaker_status: "OFF" },
    new_stock_recommendations: [{
        rank: 1,
        ticker: "AAPL",
        cluster: "core",
        component_scores: {
            fundamental: 80, valuation: 70, technical: 75,
            sentiment: 70, catalyst: 60, risk: 30,
        },
        base_composite_score: 72,
        final_composite_score: 72,
        rating: "BUY",
        conviction: "HIGH",
        recommended_weight_pct: 5,
        max_weight_allowed_pct: 10,
        entry_timing: "now",
        thesis_summary: "buy aapl",
    }],
    portfolio_action_plan: [{
        ticker: "AAPL", action: "BUY", rule_triggered: "high_conviction", rationale: "test",
    }],
    cash_allocation: { recommended_cash_pct: 20, recommended_invested_pct: 80 },
    handoff_to_constructor: {
        ready_for_construction: true,
        buy_list: ["AAPL"],
        sell_list: [],
        trim_list: [],
        notes: "go",
    },
    orchestrator_notes: { confidence_in_recommendations: "high" },
};

function constructorFixture(ready: boolean) {
    return {
        constructor_timestamp: "2026-05-08T00:00:00Z",
        construction_id: "ctor-1",
        portfolio_state_before: { total_equity: 100000, cash: 50000, positions: [] },
        target_allocations: [{ ticker: "AAPL", target_weight_pct: 5, conviction: "HIGH" }],
        trade_orders: [{
            order_sequence: 1,
            phase: "open",
            ticker: "AAPL",
            side: "BUY",
            order_type: "MARKET",
            sizing: { method: "QTY", qty: 10 },
            time_in_force: "DAY",
            rationale: "buy aapl",
        }],
        compliance_check: { all_constraints_met: true, violations: [], warnings: [] },
        ready_for_execution: ready,
    };
}

const happyPathResponses = () => [
    JSON.stringify(macroFixture),
    JSON.stringify(screenerFixture),
    JSON.stringify(fundamentalFixture),
    JSON.stringify(valuationFixture),
    JSON.stringify(technicalFixture),
    JSON.stringify(sentimentFixture),
    JSON.stringify(catalystFixture),
    JSON.stringify(riskFixture),
    JSON.stringify(orchestratorFixture),
    JSON.stringify(constructorFixture(true)),
];

function defaultRegistry() {
    return makeMockRegistry({
        handlers: {
            get_portfolio_state: async () => ({ positions: [] }),
            get_economic_calendar: async () => ({ "2026-05-08": { "08:30": ["CPI"] } }),
        },
    });
}

describe("TradingPipeline.run() — integration", () => {
    test("happy path: all stages succeed in order, populated PipelineResult", async () => {
        const provider = new FakeProvider(happyPathResponses());
        const pipeline = new TradingPipeline(provider, {
            resultsDir: makeTmpResultsDir(),
            promptsDir: path.join(process.cwd(), "src", "harness", "prompts"),
            toolRegistry: defaultRegistry(),
        });

        const result = await pipeline.run();

        expect(result.success).toBe(true);
        expect(result.macroAnalysis).toBeDefined();
        expect(result.screenerResults?.candidates.length).toBe(1);
        expect(result.fundamentalResults?.length).toBe(1);
        expect(result.valuationResults?.length).toBe(1);
        expect(result.technicalResults?.length).toBe(1);
        expect(result.sentimentResults?.length).toBe(1);
        expect(result.catalystResults?.length).toBe(1);
        expect(result.riskResults?.length).toBe(1);
        expect(result.orchestratorResult).toBeDefined();
        expect(result.constructorResult?.ready_for_execution).toBe(true);

        const callOrder = provider.requests.map((r) => r.schemaName);
        expect(callOrder).toEqual([
            "macro_analysis",
            "screener_results",
            "fundamental_batch_results",
            "valuation_batch_results",
            "technical_batch_results",
            "sentiment_batch_results",
            "catalyst_batch_results",
            "risk_batch_results",
            "orchestrator_output",
            "constructor_output",
        ]);
    });

    test("portfolio tool returns null: positions = [] propagates, pipeline still completes", async () => {
        const provider = new FakeProvider(happyPathResponses());
        const registry = makeMockRegistry({
            handlers: {
                get_portfolio_state: async () => null,
                get_economic_calendar: async () => ({ "2026-05-08": { "08:30": ["CPI"] } }),
            },
        });
        const pipeline = new TradingPipeline(provider, {
            resultsDir: makeTmpResultsDir(),
            promptsDir: path.join(process.cwd(), "src", "harness", "prompts"),
            toolRegistry: registry,
        });

        const result = await pipeline.run();
        expect(result.success).toBe(true);

        const orchestratorCall = provider.requests.find((r) => r.schemaName === "orchestrator_output");
        expect(orchestratorCall?.userPrompt).toContain("**Current Portfolio**:\n[]");
    });

    test("calendar tool returns null: economicCalendar = '' propagates, pipeline still completes", async () => {
        const provider = new FakeProvider(happyPathResponses());
        const registry = makeMockRegistry({
            handlers: {
                get_portfolio_state: async () => ({ positions: [] }),
                get_economic_calendar: async () => null,
            },
        });
        const pipeline = new TradingPipeline(provider, {
            resultsDir: makeTmpResultsDir(),
            promptsDir: path.join(process.cwd(), "src", "harness", "prompts"),
            toolRegistry: registry,
        });

        const result = await pipeline.run();
        expect(result.success).toBe(true);

        const fundamentalCall = provider.requests.find((r) => r.schemaName === "fundamental_batch_results");
        expect(fundamentalCall?.userPrompt).not.toContain("**Economic Calendar**");
    });

    test("orchestrator fails schema validation: pipeline returns success: false, no constructor call", async () => {
        const responses = happyPathResponses();
        // Replace orchestrator response (index 8) with invalid JSON shape — agent retries once, then fails.
        responses[8] = JSON.stringify({ not: "valid orchestrator" });
        responses.splice(9, 0, JSON.stringify({ still: "wrong" }));

        const provider = new FakeProvider(responses);
        const pipeline = new TradingPipeline(provider, {
            resultsDir: makeTmpResultsDir(),
            promptsDir: path.join(process.cwd(), "src", "harness", "prompts"),
            toolRegistry: defaultRegistry(),
        });

        const result = await pipeline.run();
        expect(result.success).toBe(false);
        expect(result.error).toMatch(/^Orchestrator failed:/);
        expect(result.constructorResult).toBeUndefined();
        expect(result.orchestratorResult).toBeUndefined();

        const schemas = provider.requests.map((r) => r.schemaName);
        expect(schemas).not.toContain("constructor_output");
    });

    test("portfolio tool returns isError: positions default to [], pipeline succeeds, prompts don't hallucinate", async () => {
        const provider = new FakeProvider(happyPathResponses());
        const registry = makeMockRegistry({
            handlers: {
                get_portfolio_state: async () => "alpaca: 503 service unavailable",
                get_economic_calendar: async () => ({ "2026-05-08": { "08:30": ["CPI"] } }),
            },
            isError: { get_portfolio_state: true },
        });
        const pipeline = new TradingPipeline(provider, {
            resultsDir: makeTmpResultsDir(),
            promptsDir: path.join(process.cwd(), "src", "harness", "prompts"),
            toolRegistry: registry,
        });

        const result = await pipeline.run();
        expect(result.success).toBe(true);

        const orchestratorCall = provider.requests.find((r) => r.schemaName === "orchestrator_output");
        expect(orchestratorCall?.userPrompt).toContain("**Current Portfolio**:\n[]");
        expect(orchestratorCall?.userPrompt).not.toContain("alpaca: 503");
        expect(orchestratorCall?.userPrompt).not.toContain("service unavailable");
    });

    test("calendar tool returns isError: economicCalendar defaults to '', pipeline succeeds, prompts don't hallucinate", async () => {
        const provider = new FakeProvider(happyPathResponses());
        const registry = makeMockRegistry({
            handlers: {
                get_portfolio_state: async () => ({ positions: [] }),
                get_economic_calendar: async () => "fred: rate limited",
            },
            isError: { get_economic_calendar: true },
        });
        const pipeline = new TradingPipeline(provider, {
            resultsDir: makeTmpResultsDir(),
            promptsDir: path.join(process.cwd(), "src", "harness", "prompts"),
            toolRegistry: registry,
        });

        const result = await pipeline.run();
        expect(result.success).toBe(true);

        const fundamentalCall = provider.requests.find((r) => r.schemaName === "fundamental_batch_results");
        expect(fundamentalCall?.userPrompt).not.toContain("**Economic Calendar**");
        expect(fundamentalCall?.userPrompt).not.toContain("rate limited");
    });

    test("constructor returns ready_for_execution: false: pipeline returns success: false without throwing", async () => {
        const responses = happyPathResponses();
        responses[9] = JSON.stringify(constructorFixture(false));

        const provider = new FakeProvider(responses);
        const pipeline = new TradingPipeline(provider, {
            resultsDir: makeTmpResultsDir(),
            promptsDir: path.join(process.cwd(), "src", "harness", "prompts"),
            toolRegistry: defaultRegistry(),
        });

        const result = await pipeline.run();
        expect(result.success).toBe(false);
        expect(result.error).toMatch(/not ready_for_execution/);
        expect(result.constructorResult?.ready_for_execution).toBe(false);
        expect(result.orchestratorResult).toBeDefined();
    });
});
