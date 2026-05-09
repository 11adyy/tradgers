/**
 * @fileoverview Market data types.
 * Defines types for market data including bars, quotes, indices, and economic calendar.
 * Core types used throughout the application.
 */

export interface Bar {
  t: string;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface MarketCalendarDay {
  date: string;
  open: string;
  close: string;
  settlement_date?: string;
}

export interface Quote {
  regularMarketPrice?: number;
  regularMarketVolume?: number;
  volume?: number;
  price?: number;
  t?: string;
  ax?: string;
  ap?: number;
  as?: number;
  bx?: string;
  bp?: number;
  bs?: number;
  c?: string[];
  z?: string;
}

export interface SymbolData {
  symbol: string;
  bars: Bar[];
  quote: Quote | null;
}

export interface PriceReturns {
  change_1d?: number | null;
  change_1d_pct?: number | null;
  change_1w: number | null;
  change_1w_pct: number | null;
  change_1m: number | null;
  change_1m_pct: number | null;
  change_3m?: number | null;
  change_3m_pct?: number | null;
  change_ytd: number | null;
  change_ytd_pct: number | null;
}

export interface VolumeData {
  volume: number;
  avg_volume_20d: number;
}

export interface IndexData {
  name: string;
  price: number;
  change_1d: number | null;
  change_1d_pct: number | null;
  change_1w: number | null;
  change_1w_pct: number | null;
  change_1m: number | null;
  change_1m_pct: number | null;
  change_ytd: number | null;
  change_ytd_pct: number | null;
  volume: number;
  avg_volume_20d: number;
  last_update?: string;
}

export interface VixData {
  name: string;
  level: number;
  change_1d: number;
  change_1d_pct: number;
  change_1w: number;
  change_1w_pct: number;
  change_1m: number;
  change_1m_pct: number;
  percentile_30d?: number | null;
  percentile_90d?: number | null;
  last_update?: string;
}

export interface MarketIndicesResult {
  timestamp: string;
  indices: Record<string, IndexData | VixData>;
  relative_performance: {
    leader_1w: string;
    laggard_1w: string;
    leader_1w_return?: number | null;
    laggard_1w_return?: number | null;
    spread_1w?: number | null;
    nasdaq_vs_sp500: number | null;
    smallcap_vs_largecap: number | null;
  };
  warnings: string[];
}

export interface SectorReturns {
  "1w": number | null;
  "1m": number | null;
  "3m": number | null;
  ytd: number | null;
}

export interface SectorRank {
  "1w": number | null;
  "1m": number | null;
}

export interface SectorMetric {
  ticker: string;
  name: string;
  status: "ok" | "error";
  error?: string;
  price?: number | null;
  returns: SectorReturns | null;
  rank: SectorRank;
  relative_strength: {
    vs_spy: number | null;
  };
  momentum: {
    is_accelerating: boolean | null;
    return_spread_1w_vs_1m: number | null;
  };
  volume: number | null;
  avg_volume_20d: number | null;
  volume_ratio?: number | null;
  last_update?: string;
  warnings?: string[];
}

export interface SectorPerformanceResult {
  timestamp: string;
  sectors: SectorMetric[];
  rotation_metrics: {
    top_3_tickers: string[];
    bottom_3_tickers: string[];
    performance_spread: number | null;
    leader_changes_1w_to_1m: number;
  };
  warnings: string[];
}

export interface TreasuryYield {
  yield: number | null;
  change_1w: number | null;
  change_1m: number | null;
  change_1w_bps: number | null;
  change_1m_bps: number | null;
  latest_date: string | null;
}

export interface YieldCurve {
  "2s10s_spread": number | null;
  "2s10s_spread_bps": number | null;
  spread_change_1w: number | null;
  spread_change_1w_bps: number | null;
  spread_change_1m: number | null;
  spread_change_1m_bps: number | null;
  is_inverted: boolean;
  inversion_depth?: number | null;
}

export interface FedPolicy {
  fed_funds_rate: number | null;
  last_change_date: string | null;
  last_change_amount: number | null;
  last_change_bps: number | null;
  change_direction: "cut" | "hike" | "unchanged";
  cycle_total_change?: number | null;
  latest_date: string | null;
}

export interface InterestRatesResult {
  timestamp: string;
  treasuries: {
    "2_year": TreasuryYield;
    "10_year": TreasuryYield;
    "30_year": TreasuryYield;
    "3_month"?: TreasuryYield;
    "6_month"?: TreasuryYield;
    "5_year"?: TreasuryYield;
  };
  yield_curve: YieldCurve;
  fed_policy: FedPolicy;
  warnings: string[];
}

export interface CommodityData {
  symbol: string;
  name: string;
  price?: number;
  value?: number;
  change_1w: number;
  change_1w_pct: number;
  change_1m: number;
  change_1m_pct: number;
  trend: string;
  trend_strength?: number;
  volatility_20d?: number;
  volume: number;
  avg_volume_20d: number;
  data_quality?: {
    last_update: string;
    staleness_minutes: number;
    is_stale: boolean;
  };
  error?: string;
}

export interface CommodityErrorEntry {
  symbol: string;
  name: string;
  error: string;
}

export interface CommodityCurrencyResult {
  timestamp: string;
  commodities: Record<string, CommodityData | CommodityErrorEntry>;
  currencies: Record<string, CommodityData | CommodityErrorEntry>;
  market_signals: {
    risk_appetite: string;
    risk_appetite_confidence: number;
    inflation_expectations: string;
    inflation_confidence: number;
    growth_outlook: string;
    growth_confidence: number;
    vix_level?: number | null;
    vix_interpretation?: string;
  };
  warnings: string[];
}

export interface FredRelease {
  release_id: number;
  release_name: string;
  release_date: string;
  importance: "high" | "medium" | "low";
  common_name?: string;
  category?:
    | "employment"
    | "inflation"
    | "growth"
    | "housing"
    | "manufacturing"
    | "consumer"
    | "trade"
    | "monetary"
    | "other";
  frequency?:
    | "monthly"
    | "quarterly"
    | "weekly"
    | "daily"
    | "annual"
    | "irregular";
  description?: string;
  days_until?: number;
}

export interface EconomicCalendarResult {
  timestamp: string;
  period: {
    start: string;
    end: string;
  };
  releases: FredRelease[];
  by_date: Record<string, FredRelease[]>;
  by_importance: {
    high: FredRelease[];
    medium: FredRelease[];
    low: FredRelease[];
  };
  by_category?: {
    employment: FredRelease[];
    inflation: FredRelease[];
    growth: FredRelease[];
    housing: FredRelease[];
    manufacturing: FredRelease[];
    consumer: FredRelease[];
    trade: FredRelease[];
    monetary: FredRelease[];
    other: FredRelease[];
  };
  summary: {
    total_releases: number;
    high_importance: number;
    medium_importance: number;
    low_importance: number;
    critical_events?: number;
    next_7_days?: number;
  };
  market_context?: {
    major_events_this_week: string[];
    risk_periods: Array<{
      date: string;
      events: string[];
      combined_impact: "very_high" | "high" | "medium" | "low";
    }>;
    trading_recommendations?: string[];
  };
  warnings: string[];
}
