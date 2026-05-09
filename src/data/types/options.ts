/**
 * @fileoverview Options-related types.
 * Defines types for options data including quotes, Greeks, and trading signals.
 */

export interface AlpacaOptionsQuote {
  ap: number;
  as: number;
  ax: string;
  bp: number;
  bs: number;
  bx: string;
  c: string;
  t: string;
}

export interface AlpacaOptionsTrade {
  c: string;
  p: number;
  s: number;
  t: string;
  x: string;
}

export interface AlpacaOptionsGreeks {
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
  rho: number;
}

export interface AlpacaOptionSnapshot {
  latestQuote?: AlpacaOptionsQuote;
  latestTrade?: AlpacaOptionsTrade;
  greeks?: AlpacaOptionsGreeks;
  impliedVolatility?: number;
  openInterest?: number;
}

export interface AlpacaOptionBar {
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
  t: string;
  n: number;
  vw: number;
}

export interface AlpacaOptionBarsResponse {
  bars: Record<string, AlpacaOptionBar[]>;
  next_page_token: string | null;
}

export type SentimentInterpretation =
  | "bearish_sentiment"
  | "bullish_sentiment"
  | "neutral_sentiment";

export type TradingSignal =
  | "extreme_bearish"
  | "bearish"
  | "neutral"
  | "bullish"
  | "extreme_bullish";

export interface PutCallRatioResult {
  underlying: string;
  timestamp: string;
  date_range: {
    start: string;
    end: string;
  };
  contracts_analyzed: {
    total_puts: number;
    total_calls: number;
  };
  open_interest: {
    put_oi: number;
    call_oi: number;
    put_call_ratio: number;
    interpretation: SentimentInterpretation;
  };
  volume?: {
    put_volume: number;
    call_volume: number;
    put_call_ratio: number;
    interpretation: SentimentInterpretation;
    note: string;
  };
  signal: {
    oi_signal: TradingSignal;
    volume_signal?: TradingSignal;
    combined_assessment: string;
  };
  context?: {
    oi_vs_volume_divergence: boolean;
    divergence_explanation: string;
  };
}

export interface AlpacaOptionsSnapshotsResponse {
  snapshots: Record<string, AlpacaOptionSnapshot>;
  next_page_token: string | null;
}

export interface AlpacaOptionContract {
  id: string;
  symbol: string;
  name: string;
  status: string;
  tradable: boolean;
  expiration_date: string;
  root_symbol: string;
  underlying_symbol: string;
  underlying_asset_id: string;
  type: "call" | "put";
  style: "american" | "european";
  strike_price: string;
  size: string;
  open_interest: string;
  open_interest_date: string;
  close_price: string;
  close_price_date: string;
}

export interface AlpacaOptionContractsResponse {
  option_contracts: AlpacaOptionContract[];
  next_page_token: string | null;
}

export interface ParsedOptionSymbol {
  underlying: string;
  expiration: string;
  type: "call" | "put";
  strike: number;
}

export interface OptionsChainQueryParams {
  expiration_gte?: string;
  expiration_lte?: string;
  strike_gte?: number;
  strike_lte?: number;
  option_type?: "call" | "put" | "all";
}

export interface OptionsContract {
  symbol: string;
  type: "call" | "put";
  strike: number;
  expiration: string;
  bid: number;
  ask: number;
  mid: number;
  last_price: number;
  spread_pct: number;
  iv: number;
  iv_pct: number;
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
  open_interest: number;
  last_updated: string;
}

export interface OptionsChainSummary {
  total_call_contracts: number;
  total_put_contracts: number;
  total_call_oi: number;
  total_put_oi: number;
  avg_call_iv: number;
  avg_put_iv: number;
  put_call_ratio_by_count: number;
  put_call_ratio_by_oi: number;
}

export interface DataQualityIndicators {
  has_sufficient_data: boolean;
  liquid_contracts_count: number;
  stale_data_warning: boolean;
  data_quality_notes: string[];
}

export interface OptionsChainResult {
  underlying: string;
  timestamp: string;
  contracts_count: number;
  summary: OptionsChainSummary;
  data_quality: DataQualityIndicators;
  contracts: OptionsContract[];
}

export type IVLevel = "very_low" | "low" | "neutral" | "high" | "very_high";

export type IVSkewInterpretation = "put_premium" | "call_premium" | "balanced";

export type TermStructureShape = "normal" | "inverted" | "flat";

export type IVRegime =
  | "low_volatility"
  | "normal_volatility"
  | "high_volatility"
  | "extreme_volatility";

export type IVTradingAction =
  | "buy_options"
  | "sell_premium"
  | "caution"
  | "neutral";

export interface ATMIVAnalysis {
  atm_call_iv: number;
  atm_put_iv: number;
  atm_average_iv: number;
  atm_strike: number;
  interpretation: string;
}

export interface IVDistribution {
  mean_iv: number;
  median_iv: number;
  std_dev: number;
  min_iv: number;
  max_iv: number;
  valid_contracts_count: number;
}

export interface IVSkewAnalysis {
  otm_put_iv_avg: number;
  otm_call_iv_avg: number;
  skew_value: number;
  interpretation: IVSkewInterpretation;
  explanation: string;
}

export interface TermStructureAnalysis {
  near_term_iv: number;
  mid_term_iv: number;
  far_term_iv: number;
  shape: TermStructureShape;
  explanation: string;
}

export interface IVPrimarySignal {
  action: IVTradingAction;
  reasoning: string;
  confidence: "low" | "medium" | "high";
}

export interface IVSignalContext {
  relative_to_range: string;
  skew_bias: string;
  term_structure_health: string;
}

export interface IVTradingSignals {
  iv_level: IVLevel;
  iv_regime: IVRegime;
  primary_signal: IVPrimarySignal;
  context: IVSignalContext;
}

export interface IVUseCases {
  for_long_positions: string;
  for_short_positions: string;
  for_premium_sellers: string;
}

/** Full IV Analysis result */
export interface IVAnalysisResult {
  underlying: string;
  timestamp: string;
  current_price?: number;
  atm_strike: number;
  atm_iv_analysis: ATMIVAnalysis;
  iv_distribution: IVDistribution;
  iv_skew: IVSkewAnalysis;
  term_structure: TermStructureAnalysis;
  trading_signals: IVTradingSignals;
  use_cases: IVUseCases;
}
