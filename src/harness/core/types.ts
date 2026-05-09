export interface GenerationConfig {
    maxRetries: number;
    retryDelayMs: number;
    timeoutMs: number;
    maxToolCallRounds?: number;
}

export const DEFAULT_GENERATION_CONFIG: GenerationConfig = {
    maxRetries: 3,
    retryDelayMs: 5000,
    timeoutMs: 300000,
    maxToolCallRounds: 20,
};

export interface PipelineConfig {
    promptsDir?: string;
    resultsDir?: string;
    dryRun?: boolean;
    analysisBatchSize?: number;
    toolRegistry?: import("../../tools/types.js").ToolRegistry;
}

export interface AgentContext {
    macroContext?: string;
    economicCalendar?: string;
    tickers?: string[];
    positions?: PortfolioPosition[];
    candidates?: StockCandidate[];
    fundamentalResults?: unknown[];
    valuationResults?: unknown[];
    technicalResults?: unknown[];
    sentimentResults?: unknown[];
    catalystResults?: unknown[];
    riskResults?: unknown[];
    orchestratorRecommendations?: unknown;
}

export interface AgentResult {
    success: boolean;
    data: unknown;
    error?: string;
}

export interface CondensedMacroContext {
    market_regime: string;
    risk_level: number;
    market_summary: string;
    top_sectors: string[];
    favored_sectors: string[];
    portfolio_stance: string;
}

export interface MacroAnalysis {
    analysis_timestamp?: string;
    data_as_of?: string;
    data_completeness?: string;
    regime?: {
        primary?: {
            classification?: string;
            score?: number;
            weight?: number;
        };
        secondary?: {
            classification?: string;
            score?: number;
            weight?: number;
        };
        confidence?: number;
        confidence_level?: string;
        primary_drivers?: string[];
        contradicting_signals?: string[];
    };
    risk_assessment?: {
        overall_risk_level?: number;
        risk_tier?: string;
        key_risks?: string[];
    };
    sector_guidance?: {
        favored_sectors?: Array<{ sector: string; conviction?: string; rationale?: string }>;
        neutral_sectors?: string[];
        avoided_sectors?: Array<{ sector: string; conviction?: string; rationale?: string }>;
    };
    capital_deployment?: {
        recommended_cash_pct?: number;
        recommended_invested_pct?: number;
        deployment_stance?: string;
        position_size_modifier?: number;
        rationale?: string;
    };
    event_risks?: {
        high_impact_events?: Array<{ event: string; date: string; potential_impact: string }>;
    };
    market_news_impact?: {
        headline_drivers?: Array<{
            category?: string;
            headline?: string;
            source?: string;
            market_relevance?: string;
            affected_assets?: string[];
            interpretation?: string;
        }>;
        net_bias?: string;
    };
    cross_asset_signals?: {
        dollar_trend?: string;
        commodity_signal?: string;
        yield_curve_shape?: string;
        interpretation?: string;
    };
    screener_directives?: {
        primary_screen_focus?: string;
        beta_preference?: string;
        growth_vs_value?: string;
        sectors_to_overweight?: string[];
        sectors_to_exclude?: string[];
        special_instructions?: string;
    };
    summary?: {
        one_liner?: string;
        positioning_recommendation?: string;
        key_watchpoints?: string[];
    };
    circuit_breaker_status?: string;
}

export interface PortfolioPosition {
    symbol: string;
    qty?: string;
    current_price?: string;
    market_value?: string;
    avg_entry_price?: string;
    unrealized_pl?: string;
    unrealized_plpc?: string;
}

export interface StockCandidate {
    rank: number;
    ticker: string;
    company_name?: string;
    sector?: string | null;
    market_cap_billions?: number | null;
    avg_daily_volume_millions?: number | null;
    screens_passed?: number | null;
    why_it_survived?: string;
}
