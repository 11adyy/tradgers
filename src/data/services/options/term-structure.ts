/**
 * @fileoverview Options term structure analysis service.
 * Analyzes IV term structure across different expiration dates.
 * Provides term shape classification and forward curve analysis.
 */

import type {
  OptionsContract,
  TermStructureAnalysis,
  TermStructureShape,
} from "../../types/options";
import { daysToExpiration } from "../../utils/options";
import { round } from "../../utils/number";
import { IV_ANALYSIS_CONFIG } from "../../config/technical-analysis";
import {
  getDynamicMoneynessThreshold,
  interpolateATMIV,
} from "./atm-detection";

export function calculateTermStructure(
  contracts: OptionsContract[],
  referenceATM: number
): TermStructureAnalysis {
  const nearTermContracts: OptionsContract[] = [];
  const midTermContracts: OptionsContract[] = [];
  const farTermContracts: OptionsContract[] = [];

  for (const c of contracts) {
    if (c.iv <= IV_ANALYSIS_CONFIG.MIN_IV_FOR_ATM_DETECTION) continue;

    const dte = daysToExpiration(c.expiration);
    const moneynessThreshold = getDynamicMoneynessThreshold(dte);
    const moneyness = Math.abs(c.strike - referenceATM) / referenceATM;

    if (moneyness > moneynessThreshold) continue;

    if (dte <= 30) {
      nearTermContracts.push(c);
    } else if (dte <= 60) {
      midTermContracts.push(c);
    } else {
      farTermContracts.push(c);
    }
  }

  const nearTermIV = interpolateATMIV(nearTermContracts, referenceATM);
  const midTermIV = interpolateATMIV(midTermContracts, referenceATM);
  const farTermIV = interpolateATMIV(farTermContracts, referenceATM);

  const { NORMAL_THRESHOLD, INVERTED_THRESHOLD } =
    IV_ANALYSIS_CONFIG.TERM_STRUCTURE;

  let shape: TermStructureShape;
  let explanation: string;

  if (nearTermIV === 0 || farTermIV === 0) {
    shape = "flat";
    explanation = "Insufficient ATM data across expirations";
  } else if (farTermIV > nearTermIV * NORMAL_THRESHOLD) {
    shape = "normal";
    explanation =
      "Normal upward sloping curve - far-term uncertainty priced in";
  } else if (nearTermIV > farTermIV * INVERTED_THRESHOLD) {
    shape = "inverted";
    explanation = "Inverted curve - near-term event risk or market stress";
  } else {
    shape = "flat";
    explanation = "Flat curve - IV consistent across expirations";
  }

  return {
    near_term_iv: round(nearTermIV, 4),
    mid_term_iv: round(midTermIV, 4),
    far_term_iv: round(farTermIV, 4),
    shape,
    explanation,
  };
}
