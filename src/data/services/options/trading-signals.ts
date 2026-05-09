/**
 * @fileoverview Options trading signals service.
 * Provides analysis of implied volatility (IV) and generates trading signals.
 * Includes IV distribution analysis, skewness, and trading recommendations.
 */

import type {
  OptionsContract,
  ATMIVAnalysis,
  IVDistribution,
  IVTradingSignals,
  IVLevel,
  IVRegime,
  IVTradingAction,
  IVSkewInterpretation,
  TermStructureShape,
  TermStructureAnalysis,
  IVSkewAnalysis,
  IVUseCases,
} from "../../types/options";
import { mean, median, standardDeviation, round } from "../../utils/number";
import { IV_ANALYSIS_CONFIG } from "../../config/technical-analysis";
import { liquidityWeightedIVMean } from "./atm-detection";

export function calculateATMIV(
  contracts: OptionsContract[],
  atmStrike: number
): ATMIVAnalysis {
  const atmCalls = contracts.filter(
    c => c.strike === atmStrike && c.type === "call" && c.iv > 0.05
  );
  const atmPuts = contracts.filter(
    c => c.strike === atmStrike && c.type === "put" && c.iv > 0.05
  );

  const atmCallIV = liquidityWeightedIVMean(atmCalls);
  const atmPutIV = liquidityWeightedIVMean(atmPuts);

  let atmAvgIV = 0;
  if (atmCallIV > 0 && atmPutIV > 0) {
    atmAvgIV = (atmCallIV + atmPutIV) / 2;
  } else {
    atmAvgIV = atmCallIV || atmPutIV;
  }

  const ivPct = round(atmAvgIV * 100, 2);

  return {
    atm_call_iv: round(atmCallIV, 4),
    atm_put_iv: round(atmPutIV, 4),
    atm_average_iv: round(atmAvgIV, 4),
    atm_strike: atmStrike,
    interpretation:
      atmAvgIV > 0 ? `Average ATM IV of ${ivPct}%` : "ATM IV data unavailable",
  };
}

export function calculateIVDistribution(
  contracts: OptionsContract[],
  _atmIV: number
): IVDistribution {
  const validIVs = contracts
    .filter(
      c =>
        c.iv > IV_ANALYSIS_CONFIG.MIN_IV_FOR_DISTRIBUTION &&
        c.iv < IV_ANALYSIS_CONFIG.MAX_IV_FOR_DISTRIBUTION
    )
    .map(c => c.iv);

  if (validIVs.length === 0) {
    return {
      mean_iv: 0,
      median_iv: 0,
      std_dev: 0,
      min_iv: 0,
      max_iv: 0,
      valid_contracts_count: 0,
    };
  }

  const minIV = Math.min(...validIVs);
  const maxIV = Math.max(...validIVs);

  return {
    mean_iv: round(mean(validIVs), 4),
    median_iv: round(median(validIVs), 4),
    std_dev: round(standardDeviation(validIVs), 4),
    min_iv: round(minIV, 4),
    max_iv: round(maxIV, 4),
    valid_contracts_count: validIVs.length,
  };
}

function classifyIVRegime(avgIV: number): IVRegime {
  const { LOW_THRESHOLD, NORMAL_THRESHOLD, HIGH_THRESHOLD } =
    IV_ANALYSIS_CONFIG.IV_REGIME;
  if (avgIV < LOW_THRESHOLD) return "low_volatility";
  if (avgIV < NORMAL_THRESHOLD) return "normal_volatility";
  if (avgIV < HIGH_THRESHOLD) return "high_volatility";
  return "extreme_volatility";
}

function classifyIVLevelFromRegime(regime: IVRegime): IVLevel {
  switch (regime) {
    case "low_volatility":
      return "low";
    case "normal_volatility":
      return "neutral";
    case "high_volatility":
      return "high";
    case "extreme_volatility":
      return "very_high";
  }
}

function generatePrimarySignal(
  ivRegime: IVRegime,
  shape: TermStructureShape,
  _skew: IVSkewInterpretation
): {
  action: IVTradingAction;
  reasoning: string;
  confidence: "low" | "medium" | "high";
} {
  if (ivRegime === "low_volatility" && shape === "normal") {
    return {
      action: "buy_options",
      reasoning:
        "IV is in low volatility regime and term structure is normal. Good time to buy premium for directional plays or protective hedges.",
      confidence: "high",
    };
  }

  if (
    (ivRegime === "high_volatility" || ivRegime === "extreme_volatility") &&
    shape === "inverted"
  ) {
    return {
      action: "sell_premium",
      reasoning:
        "IV is elevated with inverted term structure, indicating market stress. Consider selling near-term premium or credit spreads.",
      confidence: "high",
    };
  }

  if (ivRegime === "extreme_volatility") {
    return {
      action: "sell_premium",
      reasoning:
        "IV is in extreme volatility regime. Options are expensive - consider premium selling strategies.",
      confidence: "medium",
    };
  }

  if (shape === "inverted") {
    return {
      action: "caution",
      reasoning:
        "Inverted term structure signals market stress or event risk. Be cautious with directional trades.",
      confidence: "medium",
    };
  }

  if (ivRegime === "low_volatility") {
    return {
      action: "buy_options",
      reasoning:
        "IV is in low volatility regime. Options are relatively cheap for directional plays.",
      confidence: "medium",
    };
  }

  return {
    action: "neutral",
    reasoning: `IV is in ${ivRegime.replace("_", " ")} with ${shape} term structure. No strong signal.`,
    confidence: "low",
  };
}

export function generateTradingSignals(
  distribution: IVDistribution,
  termStructure: TermStructureAnalysis,
  skew: IVSkewAnalysis
): IVTradingSignals {
  const ivRegime = classifyIVRegime(distribution.mean_iv);
  const ivLevel = classifyIVLevelFromRegime(ivRegime);

  const primarySignal = generatePrimarySignal(
    ivRegime,
    termStructure.shape,
    skew.interpretation
  );

  let relativeToRange: string;
  switch (ivRegime) {
    case "low_volatility":
      relativeToRange = "below_average";
      break;
    case "normal_volatility":
      relativeToRange = "average";
      break;
    case "high_volatility":
      relativeToRange = "above_average";
      break;
    case "extreme_volatility":
      relativeToRange = "well_above_average";
      break;
  }

  let skewBias: string;
  if (skew.interpretation === "put_premium") skewBias = "defensive";
  else if (skew.interpretation === "call_premium") skewBias = "speculative";
  else skewBias = "neutral";

  return {
    iv_level: ivLevel,
    iv_regime: ivRegime,
    primary_signal: primarySignal,
    context: {
      relative_to_range: relativeToRange,
      skew_bias: skewBias,
      term_structure_health: termStructure.shape,
    },
  };
}

export function generateUseCases(
  _distribution: IVDistribution,
  signals: IVTradingSignals
): IVUseCases {
  const ivLevel = signals.iv_level;

  let forLong: string;
  let forShort: string;
  let forPremiumSellers: string;

  if (ivLevel === "very_low") {
    forLong =
      "IV is cheap - long calls are favorably priced. Consider buying if directional conviction is strong.";
    forShort =
      "Protective puts are cheaply priced - good time to hedge long stock positions.";
    forPremiumSellers =
      "IV is too low for compelling premium selling. Returns may not justify risk.";
  } else if (ivLevel === "low") {
    forLong =
      "IV is below average - options are reasonably priced for directional plays.";
    forShort =
      "Put protection is fairly priced. Consider hedging if concerned about downside.";
    forPremiumSellers = "IV is low - wait for a spike before selling premium.";
  } else if (ivLevel === "neutral") {
    forLong =
      "IV is moderate - options are fairly priced. Buy if conviction warrants.";
    forShort =
      "Put IV is average - protective puts are reasonably priced but not cheap.";
    forPremiumSellers =
      "IV moderate - premium selling returns are average. Consider if you have edge.";
  } else if (ivLevel === "high") {
    forLong =
      "IV is elevated - options are expensive. Consider spreads to reduce cost.";
    forShort =
      "Put protection is expensive due to high IV. Consider put spreads for cheaper hedging.";
    forPremiumSellers =
      "Elevated IV creates opportunity for premium selling. Consider credit spreads or iron condors.";
  } else {
    forLong =
      "IV is very high - options are expensive. Avoid outright long options unless expecting extreme move.";
    forShort =
      "Very high IV makes put protection expensive. Use spreads or wait for IV decline.";
    forPremiumSellers =
      "Excellent environment for premium selling. High IV provides rich premium income.";
  }

  return {
    for_long_positions: forLong,
    for_short_positions: forShort,
    for_premium_sellers: forPremiumSellers,
  };
}
