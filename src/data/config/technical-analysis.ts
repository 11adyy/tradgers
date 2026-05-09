/**
 * @fileoverview Technical analysis configuration.
 * Defines constants and configuration values for technical indicators.
 * Includes thresholds for RSI, Bollinger Bands, volume analysis, etc.
 */

export const RSI_CONFIG = {
  PERIOD: 14,
  OVERSOLD: 30,
  OVERBOUGHT: 70,
} as const;

export const VOLUME_CONFIG = {
  ABOVE_THRESHOLD: 1.2,
  BELOW_THRESHOLD: 0.8,
} as const;

export const BOLLINGER_CONFIG = {
  NEAR_THRESHOLD: 0.3,
} as const;

export const SCORE_WEIGHTS = {
  RSI: 0.2,
  MACD: 0.25,
  MOVING_AVERAGES: 0.3,
  VOLUME: 0.15,
  BOLLINGER: 0.1,
} as const;

export const SIGNAL_THRESHOLDS = {
  BULLISH: 6.5,
  BEARISH: 3.5,
  STRONG: 7.5,
  STRONG_BEARISH: 2.5,
} as const;

export const MOMENTUM_THRESHOLDS = {
  STRONG_BULLISH: 8,
  BULLISH: 6,
  NEUTRAL: 4,
  BEARISH: 2,
} as const;

export const TIMEFRAME_DAYS: Record<string, number> = {
  "1D": 1,
  "5D": 5,
  "1M": 21,
  "3M": 63,
  "6M": 126,
  "1Y": 252,
} as const;

export const TIMEFRAME_KEYS = [
  "1D",
  "5D",
  "1M",
  "3M",
  "6M",
  "YTD",
  "1Y",
] as const;
export type TimeframeKey = (typeof TIMEFRAME_KEYS)[number];

export const SUPPORT_RESISTANCE_CONFIG = {
  DEFAULT_LOOKBACK_DAYS: 252,
  SWING_WINDOW_SIZE: 5,
  MA_PROXIMITY_THRESHOLD_PCT: 5,
  LEVEL_TOLERANCE_PCT: 1.0,
  MAX_LEVELS: 5,
} as const;

export const IV_ANALYSIS_CONFIG = {
  MAX_IV_FOR_ATM_DETECTION: 2.0,
  MIN_IV_FOR_ATM_DETECTION: 0.05,
  MAX_SPREAD_PCT_FOR_ATM: 50,
  MIN_SPREAD_PCT: 0.1,
  MIN_IV_FOR_DISTRIBUTION: 0.05,
  MAX_IV_FOR_DISTRIBUTION: 2.0,
  MIN_DTE_FOR_ATM: 3,
  IV_REGIME: {
    LOW_THRESHOLD: 0.15,
    NORMAL_THRESHOLD: 0.3,
    HIGH_THRESHOLD: 0.5,
  },
  SKEW: {
    PUT_PREMIUM_THRESHOLD: 1.1,
    CALL_PREMIUM_THRESHOLD: 0.95,
  },
  TERM_STRUCTURE: {
    NORMAL_THRESHOLD: 1.1,
    INVERTED_THRESHOLD: 1.1,
  },
} as const;

export const OPTIONS_CHAIN_CONFIG = {
  EXPIRATION_DAYS: 30,
  STRIKE_RANGE_PCT: 0.15,
  MIN_SPREAD_PCT: 0.1,
  MIN_VALID_IV: 0.01,
  MAX_VALID_IV: 5.0,
  MIN_CONTRACTS_FOR_RELIABLE_STATS: 10,
  LIQUID_SPREAD_THRESHOLD: 5.0,
  STALE_DATA_HOURS: 24,
} as const;

export const SHORT_INTEREST_THRESHOLDS = {
  HIGH_PCT_FLOAT: 20,
  ELEVATED_PCT_FLOAT: 10,
  MODERATE_PCT_FLOAT: 5,
  HIGH_SHORT_RATIO: 5,
  MODERATE_SHORT_RATIO: 3,
  LOW_SHORT_RATIO: 2,
  STRONG_CONTRARIAN_PCT: 25,
  CONTRARIAN_PCT: 15,
  NEUTRAL_PCT: 5,
} as const;

export const EARNINGS_CONFIG = {
  IMMINENT_DAYS: 7,
  SOON_DAYS: 14,
} as const;

export const PEER_GROUP_CONFIG = {
  MARKET_CAP_MIN_MULTIPLIER: 0.25,
  MARKET_CAP_MAX_MULTIPLIER: 4.0,
} as const;

export const VIX_THRESHOLDS = {
  HIGH_FEAR: 30,
  ELEVATED_UNCERTAINTY: 20,
  MODERATE: 15,
} as const;

export const RISK_APPETITE_THRESHOLDS = {
  STRONG_RISK_ON: 0.8,
  RISK_ON: 0.3,
  RISK_OFF: -0.3,
  STRONG_RISK_OFF: -0.8,
} as const;

export const ALPACA_OPTIONS_CONFIG = {
  MAX_PAGES: 10,
  DEFAULT_LIMIT: 100,
  OPTIONS_FEED: "indicative",
} as const;

export const ANALYST_GRADES = {
  BULLISH: [
    "strong buy",
    "buy",
    "outperform",
    "overweight",
    "positive",
    "accumulate",
    "add",
  ],
  BEARISH: [
    "sell",
    "strong sell",
    "underperform",
    "underweight",
    "negative",
    "reduce",
  ],
} as const;

export interface PutCallRatioSymbolThresholds {
  extreme_bearish: number;
  bearish: number;
  neutral_low: number;
  neutral_high: number;
  bullish: number;
  extreme_bullish: number;
}

export const PUT_CALL_RATIO_THRESHOLDS: Record<
  string,
  PutCallRatioSymbolThresholds
> = {
  SPY: {
    extreme_bearish: 2.5,
    bearish: 2.0,
    neutral_low: 1.5,
    neutral_high: 2.0,
    bullish: 1.3,
    extreme_bullish: 1.0,
  },
  QQQ: {
    extreme_bearish: 1.8,
    bearish: 1.4,
    neutral_low: 1.0,
    neutral_high: 1.4,
    bullish: 0.8,
    extreme_bullish: 0.6,
  },
  IWM: {
    extreme_bearish: 1.8,
    bearish: 1.4,
    neutral_low: 1.0,
    neutral_high: 1.3,
    bullish: 0.8,
    extreme_bullish: 0.5,
  },
  XLF: {
    extreme_bearish: 1.5,
    bearish: 1.2,
    neutral_low: 0.8,
    neutral_high: 1.2,
    bullish: 0.6,
    extreme_bullish: 0.4,
  },
  XLE: {
    extreme_bearish: 1.5,
    bearish: 1.2,
    neutral_low: 0.8,
    neutral_high: 1.2,
    bullish: 0.6,
    extreme_bullish: 0.4,
  },
  XLK: {
    extreme_bearish: 1.5,
    bearish: 1.2,
    neutral_low: 0.8,
    neutral_high: 1.2,
    bullish: 0.6,
    extreme_bullish: 0.4,
  },
  DEFAULT: {
    extreme_bearish: 1.5,
    bearish: 1.2,
    neutral_low: 0.7,
    neutral_high: 1.2,
    bullish: 0.7,
    extreme_bullish: 0.5,
  },
};
