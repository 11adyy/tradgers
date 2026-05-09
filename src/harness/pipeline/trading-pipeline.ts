import * as fs from "fs";
import * as path from "path";
import type { LLMProvider } from "../providers/base-provider.js";
import { logInfo, logError, logWarn, DEFAULT_BATCH_SIZE, runWithConcurrency } from "../core/utils.js";
import type { PipelineConfig, PortfolioPosition, StockCandidate } from "../core/types.js";
import type { ToolRegistry } from "@tools/types";

import { modelIdToPathSegment } from "../model-registry.js";
import { MacroAgent, type MacroAnalysisResult } from "../agents/macro-agent.js";
import { ScreenerAgent, type ScreenerResult } from "../agents/screener-agent.js";
import { FundamentalAgent, type FundamentalResult } from "../agents/fundamental-agent.js";
import { ValuationAgent, type ValuationResult } from "../agents/valuation-agent.js";
import { TechnicalAgent, type TechnicalResult } from "../agents/technical-agent.js";
import { SentimentAgent, type SentimentResult } from "../agents/sentiment-agent.js";
import { CatalystAgent, type CatalystResult } from "../agents/catalyst-agent.js";
import { RiskAgent, type RiskResult } from "../agents/risk-agent.js";
import { OrchestratorAgent, type OrchestratorResult } from "../agents/orchestrator-agent.js";
import { ConstructorAgent, type ConstructorResult } from "../agents/constructor-agent.js";

export { callToolJson } from "./tool-call.js";
import { callToolJson } from "./tool-call.js";

export interface PipelineResult {
    success: boolean;
    macroAnalysis?: MacroAnalysisResult;
    screenerResults?: ScreenerResult;
    fundamentalResults?: FundamentalResult[];
    valuationResults?: ValuationResult[];
    technicalResults?: TechnicalResult[];
    sentimentResults?: SentimentResult[];
    catalystResults?: CatalystResult[];
    riskResults?: RiskResult[];
    orchestratorResult?: OrchestratorResult;
    constructorResult?: ConstructorResult;
    error?: string;
}

interface AnalysisBundle {
    fundamental: FundamentalResult[];
    valuation: ValuationResult[];
    technical: TechnicalResult[];
    sentiment: SentimentResult[];
    catalyst: CatalystResult[];
    risk: RiskResult[];
}

interface AnalysisContext {
    macroContext: string;
    economicCalendar: string;
    tickers: string[];
    candidates: StockCandidate[];
    positions: PortfolioPosition[];
}

export class TradingPipeline {
    private provider: LLMProvider;
    private config: PipelineConfig;
    private resultsDir: string;
    private timestamp: string;

    constructor(provider: LLMProvider, config: PipelineConfig) {
        this.provider = provider;
        this.config = config;

        const modelSegment = modelIdToPathSegment(provider.model);
        this.resultsDir =
            config.resultsDir ||
            path.join(process.cwd(), "results", provider.name, modelSegment);
        this.timestamp = new Date().toISOString().replace(/:/g, "-").replace(/\..+/, "");

        if (!fs.existsSync(this.resultsDir)) {
            fs.mkdirSync(this.resultsDir, { recursive: true });
        }

        logInfo("Pipeline initialized", {
            model: provider.model,
            dryRun: config.dryRun || false,
        });
    }

    private saveResult(name: string, data: unknown): void {
        const filePath = path.join(this.resultsDir, `${name}-${this.timestamp}.json`);
        fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
    }

    private async fetchPortfolioState(toolRegistry: ToolRegistry): Promise<PortfolioPosition[]> {
        const portfolioState = await callToolJson<{ positions?: PortfolioPosition[] }>(
            toolRegistry,
            "get_portfolio_state",
        );
        if (portfolioState?.positions && Array.isArray(portfolioState.positions)) {
            return portfolioState.positions;
        }
        return [];
    }

    private async fetchEconomicCalendar(toolRegistry: ToolRegistry): Promise<string> {
        const calendarData = await callToolJson<Record<string, Record<string, string[]>>>(
            toolRegistry,
            "get_economic_calendar",
        );
        if (calendarData) {
            logInfo("Economic calendar fetched successfully");
            return JSON.stringify(calendarData, null, 2);
        }
        return "";
    }

    private async runAnalysisAgents(
        toolRegistry: ToolRegistry,
        promptsDir: string,
        batchSize: number,
        agentConcurrency: number,
        ctx: AnalysisContext,
    ): Promise<AnalysisBundle> {
        type AnalysisResult =
            | { type: "fundamental"; data: FundamentalResult[]; success: boolean; error?: string }
            | { type: "valuation"; data: ValuationResult[]; success: boolean; error?: string }
            | { type: "technical"; data: TechnicalResult[]; success: boolean; error?: string }
            | { type: "sentiment"; data: SentimentResult[]; success: boolean; error?: string }
            | { type: "catalyst"; data: CatalystResult[]; success: boolean; error?: string }
            | { type: "risk"; data: RiskResult[]; success: boolean; error?: string };

        const tasks: Array<() => Promise<AnalysisResult>> = [
            async () => {
                const agent = new FundamentalAgent(this.provider, toolRegistry, promptsDir, batchSize);
                const result = await agent.run(ctx);
                if (!result.success) logWarn(`FundamentalAgent failed: ${result.error}`);
                return { type: "fundamental", data: (result.data || []) as FundamentalResult[], success: result.success, error: result.error };
            },
            async () => {
                const agent = new ValuationAgent(this.provider, toolRegistry, promptsDir, batchSize);
                const result = await agent.run(ctx);
                if (!result.success) logWarn(`ValuationAgent failed: ${result.error}`);
                return { type: "valuation", data: (result.data || []) as ValuationResult[], success: result.success, error: result.error };
            },
            async () => {
                const agent = new TechnicalAgent(this.provider, toolRegistry, promptsDir, batchSize);
                const result = await agent.run(ctx);
                if (!result.success) logWarn(`TechnicalAgent failed: ${result.error}`);
                return { type: "technical", data: (result.data || []) as TechnicalResult[], success: result.success, error: result.error };
            },
            async () => {
                const agent = new SentimentAgent(this.provider, toolRegistry, promptsDir, batchSize);
                const result = await agent.run(ctx);
                if (!result.success) logWarn(`SentimentAgent failed: ${result.error}`);
                return { type: "sentiment", data: (result.data || []) as SentimentResult[], success: result.success, error: result.error };
            },
            async () => {
                const agent = new CatalystAgent(this.provider, toolRegistry, promptsDir, batchSize);
                const result = await agent.run(ctx);
                if (!result.success) logWarn(`CatalystAgent failed: ${result.error}`);
                return { type: "catalyst", data: (result.data || []) as CatalystResult[], success: result.success, error: result.error };
            },
            async () => {
                const agent = new RiskAgent(this.provider, toolRegistry, promptsDir, batchSize);
                const result = await agent.run(ctx);
                if (!result.success) logWarn(`RiskAgent failed: ${result.error}`);
                return { type: "risk", data: (result.data || []) as RiskResult[], success: result.success, error: result.error };
            },
        ];

        const results = await runWithConcurrency(tasks, agentConcurrency);
        const failures = results.filter((r) => !r.success);
        if (failures.length > 0) {
            logWarn(`${failures.length} analysis agents failed`, {
                failures: failures.map((f) => ({ type: f.type, error: f.error })),
            });
        }

        return {
            fundamental: (results.find((r) => r.type === "fundamental")?.data ?? []) as FundamentalResult[],
            valuation: (results.find((r) => r.type === "valuation")?.data ?? []) as ValuationResult[],
            technical: (results.find((r) => r.type === "technical")?.data ?? []) as TechnicalResult[],
            sentiment: (results.find((r) => r.type === "sentiment")?.data ?? []) as SentimentResult[],
            catalyst: (results.find((r) => r.type === "catalyst")?.data ?? []) as CatalystResult[],
            risk: (results.find((r) => r.type === "risk")?.data ?? []) as RiskResult[],
        };
    }

    async run(): Promise<PipelineResult> {
        logInfo("=== Trading Pipeline Starting ===");
        logInfo(`Model: ${this.provider.model}`);
        if (this.config.dryRun) {
            logInfo("DRY RUN MODE - Orders will not be executed");
        }

        const promptsDir =
            this.config.promptsDir || path.join(process.cwd(), "src", "harness", "prompts");
        const toolRegistry = this.config.toolRegistry
            ?? (await import("@tools/index")).createDefaultRegistry();

        try {
            logInfo("STEP 1: Running Macro Agent");
            const macroAgent = new MacroAgent(this.provider, toolRegistry, promptsDir);
            const macroResult = await macroAgent.run({});
            if (!macroResult.success) throw new Error(`Macro agent failed: ${macroResult.error}`);
            const macroAnalysis = macroResult.data as MacroAnalysisResult;
            this.saveResult("macro-analysis", macroAnalysis);

            logInfo("STEP 2: Running Screener Agent");
            const screenerAgent = new ScreenerAgent(this.provider, toolRegistry, promptsDir);
            const screenerResult = await screenerAgent.run({
                macroContext: JSON.stringify(macroAnalysis),
            });
            if (!screenerResult.success) throw new Error(`Screener agent failed: ${screenerResult.error}`);
            const screenerResults = screenerResult.data as ScreenerResult;
            this.saveResult("screener-results", screenerResults);

            logInfo("STEP 3: Fetching Portfolio State and Economic Calendar");
            let positions: PortfolioPosition[] = [];
            let economicCalendar = "";
            try {
                positions = await this.fetchPortfolioState(toolRegistry);
                economicCalendar = await this.fetchEconomicCalendar(toolRegistry);
            } catch (error) {
                logError("Failed to fetch portfolio or economic calendar", error);
            }

            const candidates: StockCandidate[] = screenerResults.candidates || [];
            const candidateTickers = candidates.map((c) => c.ticker).filter(Boolean);
            const positionTickers = positions.map((p) => p.symbol).filter(Boolean);
            const allTickers = [...new Set([...candidateTickers, ...positionTickers])];

            logInfo("STEP 4: Running Analysis Agents (Fundamental, Valuation, Technical, Sentiment, Catalyst, Risk)");
            const batchSize = this.config.analysisBatchSize || DEFAULT_BATCH_SIZE;
            const agentConcurrency = 1;
            logInfo(`Running 6 analysis agents with concurrency ${agentConcurrency} on ${allTickers.length} tickers`, { tickers: allTickers });

            const analysisCtx: AnalysisContext = {
                macroContext: JSON.stringify(macroAnalysis),
                economicCalendar,
                tickers: allTickers,
                candidates,
                positions,
            };
            const analysis = await this.runAnalysisAgents(
                toolRegistry,
                promptsDir,
                batchSize,
                agentConcurrency,
                analysisCtx,
            );

            this.saveResult("fundamental-analysis", analysis.fundamental);
            this.saveResult("valuation-analysis", analysis.valuation);
            this.saveResult("technical-analysis", analysis.technical);
            this.saveResult("sentiment-analysis", analysis.sentiment);
            this.saveResult("catalyst-analysis", analysis.catalyst);
            this.saveResult("risk-analysis", analysis.risk);

            logInfo("STEP 5: Running Orchestrator Agent");
            const orchestratorAgent = new OrchestratorAgent(this.provider, toolRegistry, promptsDir);
            const orchResult = await orchestratorAgent.run({
                macroContext: JSON.stringify(macroAnalysis),
                economicCalendar,
                fundamentalResults: analysis.fundamental,
                valuationResults: analysis.valuation,
                technicalResults: analysis.technical,
                sentimentResults: analysis.sentiment,
                catalystResults: analysis.catalyst,
                riskResults: analysis.risk,
                positions,
            });
            if (!orchResult.success) {
                logError("Orchestrator agent failed", new Error(orchResult.error || "Unknown error"));
                return {
                    success: false,
                    error: `Orchestrator failed: ${orchResult.error}`,
                    macroAnalysis,
                    screenerResults,
                    fundamentalResults: analysis.fundamental,
                    valuationResults: analysis.valuation,
                    technicalResults: analysis.technical,
                    sentimentResults: analysis.sentiment,
                    catalystResults: analysis.catalyst,
                    riskResults: analysis.risk,
                };
            }
            const orchestratorResult = orchResult.data as OrchestratorResult;
            this.saveResult("orchestrator-recommendations", orchestratorResult);

            logInfo("STEP 6: Running Constructor Agent");
            const constructorAgent = new ConstructorAgent(this.provider, toolRegistry, promptsDir);
            const constResult = await constructorAgent.run({
                orchestratorRecommendations: orchestratorResult,
                macroContext: JSON.stringify(macroAnalysis),
                economicCalendar,
                positions,
            });
            if (!constResult.success) {
                logError("Constructor agent failed", new Error(constResult.error || "Unknown error"));
                return {
                    success: false,
                    error: `Constructor failed: ${constResult.error}`,
                    macroAnalysis,
                    screenerResults,
                    fundamentalResults: analysis.fundamental,
                    valuationResults: analysis.valuation,
                    technicalResults: analysis.technical,
                    sentimentResults: analysis.sentiment,
                    catalystResults: analysis.catalyst,
                    riskResults: analysis.risk,
                    orchestratorResult,
                };
            }

            const constructorResult = constResult.data as ConstructorResult | undefined;
            if (!constructorResult?.ready_for_execution) {
                const reason = constructorResult
                    ? "Constructor returned not ready_for_execution"
                    : "Constructor returned no data";
                logError(reason, new Error(reason));
                return {
                    success: false,
                    error: reason,
                    macroAnalysis,
                    screenerResults,
                    fundamentalResults: analysis.fundamental,
                    valuationResults: analysis.valuation,
                    technicalResults: analysis.technical,
                    sentimentResults: analysis.sentiment,
                    catalystResults: analysis.catalyst,
                    riskResults: analysis.risk,
                    orchestratorResult,
                    constructorResult,
                };
            }

            this.saveResult("portfolio-construction", constructorResult);

            if (constructorResult.trade_orders?.length) {
                logInfo("STEP 7: Trade orders generated", {
                    orderCount: constructorResult.trade_orders.length,
                    sellOrders: constructorResult.trade_orders.filter((o) => o.side === "SELL").length,
                    buyOrders: constructorResult.trade_orders.filter((o) => o.side === "BUY").length,
                });
                logInfo("To execute orders, run: tradgers execute <orders-file.json> [--live]");
            }

            logInfo("=== Pipeline Completed Successfully ===");

            return {
                success: true,
                macroAnalysis,
                screenerResults,
                fundamentalResults: analysis.fundamental,
                valuationResults: analysis.valuation,
                technicalResults: analysis.technical,
                sentimentResults: analysis.sentiment,
                catalystResults: analysis.catalyst,
                riskResults: analysis.risk,
                orchestratorResult,
                constructorResult,
            };

        } catch (error) {
            const errorMsg = error instanceof Error ? error.message : String(error);
            logError("Pipeline failed", error);
            return { success: false, error: errorMsg };
        }
    }
}
