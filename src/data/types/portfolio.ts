/**
 * @fileoverview Portfolio-related types.
 * Defines types for account data, positions, and portfolio state from Alpaca.
 */

export interface AlpacaAccount {
  id: string;
  account_number: string;
  status: string;
  currency: string;
  buying_power: string;
  regt_buying_power: string;
  daytrading_buying_power: string;
  cash: string;
  portfolio_value: string;
  pattern_day_trader: boolean;
  trading_blocked: boolean;
  transfers_blocked: boolean;
  account_blocked: boolean;
  created_at: string;
  trade_suspended_by_user: boolean;
  multiplier: string;
  shorting_enabled: boolean;
  equity: string;
  last_equity: string;
  long_market_value: string;
  short_market_value: string;
  initial_margin: string;
  maintenance_margin: string;
  last_maintenance_margin: string;
  sma: string;
  daytrade_count: number;
  accrued_fees: string;
  pending_transfer_in: string;
  pending_transfer_out: string;
}

export interface AlpacaPosition {
  asset_id: string;
  symbol: string;
  exchange: string;
  asset_class: string;
  asset_marginable: boolean;
  qty: string;
  avg_entry_price: string;
  side: string;
  market_value: string;
  cost_basis: string;
  unrealized_pl: string;
  unrealized_plpc: string;
  unrealized_intraday_pl: string;
  unrealized_intraday_plpc: string;
  current_price: string;
  lastday_price: string;
  change_today: string;
  qty_available: string;
}

export interface PortfolioState {
  account: AlpacaAccount;
  positions: AlpacaPosition[];
  summary: PortfolioSummary;
}

export interface PortfolioSummary {
  total_equity: number;
  cash: number;
  invested_value: number;
  invested_pct: number;
  position_count: number;
  total_unrealized_pl: number;
  total_unrealized_plpc: number;
}
