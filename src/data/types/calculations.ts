/**
 * @fileoverview Portfolio calculation types.
 * Defines types for portfolio allocation and trade order calculations.
 * Includes input/output types for calculation services.
 */

// =============================================================================
// PORTFOLIO ALLOCATION TYPES
// =============================================================================

export type ConvictionLevel = "HIGH" | "MEDIUM" | "LOW";

export interface StockRecommendation {
  ticker: string;
  conviction: ConvictionLevel;
  weighted_score: number;
}

export interface PortfolioAllocationInput {
  recommendations: StockRecommendation[];
  total_equity: number;
  max_position_pct?: number;
  min_invested_pct?: number;
  max_positions?: number;
  target_cash_pct?: number;
}

export interface StockAllocation {
  ticker: string;
  weight_pct: number;
  dollar_amount: number;
  conviction: ConvictionLevel;
}

export interface PortfolioAllocationResult {
  allocations: StockAllocation[];
  total_invested_pct: number;
  cash_pct: number;
  position_count: number;
  constraints_met: boolean;
  adjustments_made: string[];
  warnings: string[];
}

// =============================================================================
// TRADE ORDERS TYPES
// =============================================================================

export interface CurrentPosition {
  ticker: string;
  shares: number;
  market_value: number;
}

export interface TargetAllocation {
  ticker: string;
  target_weight_pct: number;
}

export interface TradeOrdersInput {
  current_positions: CurrentPosition[];
  target_allocations: TargetAllocation[];
  total_equity: number;
  current_prices: Record<string, number>;
  cash_available?: number;
}

export interface SellOrder {
  ticker: string;
  qty: number;
  isSellAll: boolean;
  estimated_proceeds: number;
  rationale: string;
}

export interface BuyOrder {
  ticker: string;
  notional: number;
  estimated_shares: number;
  rationale: string;
}

export interface PortfolioAfterPosition {
  ticker: string;
  shares: number;
  market_value: number;
  weight_pct: number;
}

export interface PortfolioAfterState {
  positions: PortfolioAfterPosition[];
  estimated_cash: number;
  cash_weight_pct: number;
  total_equity: number;
}

export interface TradeOrdersResult {
  sells: SellOrder[];
  buys: BuyOrder[];
  execution_sequence: string[];
  net_cash_flow: number;
  summary: {
    total_sells: number;
    total_buys: number;
    sell_proceeds: number;
    buy_cost: number;
  };
  portfolio_after: PortfolioAfterState;
  warnings: string[];
}
