/**
 * @fileoverview Implied volatility (IV) analysis service.
 * Provides IV calculations including weighted IV, IV distribution, and term structure.
 * Analyzes IV surface across strikes and expirations.
 */

import { optionsChainService } from "./options-chain";
import { getStockQuote } from "./alpaca-options";
import type { IVAnalysisResult } from "../../types/options";
import { formatDate } from "../../utils/date";
import {
  filterForATMDetection,
  findATMStrike,
  calculateDynamicIVBounds,
  filterCleanContracts,
} from "./atm-detection";
import { calculateIVSkew } from "./skew-analysis";
import { calculateTermStructure } from "./term-structure";
import {
  calculateATMIV,
  calculateIVDistribution,
  generateTradingSignals,
  generateUseCases,
} from "./trading-signals";

export interface GetIVAnalysisParams {
  underlying: string;
  currentPrice?: number;
}

export async function getIVAnalysis(
  params: GetIVAnalysisParams
): Promise<IVAnalysisResult> {
  const symbolRegex = /^[A-Z]{1,5}$/;
  const normalizedSymbol = params.underlying.toUpperCase().trim();
  if (!symbolRegex.test(normalizedSymbol)) {
    throw new Error(
      `Invalid symbol format: "${params.underlying}". Expected 1-5 uppercase letters (e.g., AAPL, SPY).`
    );
  }

  if (params.currentPrice !== undefined && params.currentPrice <= 0) {
    throw new Error(
      `Invalid current_price: ${params.currentPrice}. Must be a positive number.`
    );
  }

  const today = new Date();
  const threeMonthsOut = new Date(today);
  threeMonthsOut.setDate(threeMonthsOut.getDate() + 90);

  let currentPrice = params.currentPrice;
  if (!currentPrice) {
    const fetchedPrice = await getStockQuote(normalizedSymbol);
    if (fetchedPrice) {
      currentPrice = fetchedPrice;
    }
  }

  const chainData = await optionsChainService.getOptionsChain({
    underlying: normalizedSymbol,
    expirationGte: formatDate(today),
    expirationLte: formatDate(threeMonthsOut),
    optionType: "all",
  });

  if (chainData.contracts.length === 0) {
    throw new Error(
      `No options found for ${normalizedSymbol}. The symbol may not have listed options, or options data is temporarily unavailable.`
    );
  }

  const atmDetectionContracts = filterForATMDetection(chainData.contracts);
  if (atmDetectionContracts.length === 0) {
    throw new Error(
      `No valid options data for ${normalizedSymbol} for ATM detection. The available options may be too illiquid or have missing Greeks data.`
    );
  }

  const atmStrike = findATMStrike(atmDetectionContracts, currentPrice);
  if (atmStrike === 0) {
    throw new Error(
      `Could not determine ATM strike for ${normalizedSymbol}. Please provide the current_price parameter to help identify the ATM strike.`
    );
  }

  const ivBounds = calculateDynamicIVBounds(chainData.contracts);

  const cleanContracts = filterCleanContracts(
    chainData.contracts,
    atmStrike,
    ivBounds
  );
  if (cleanContracts.length === 0) {
    throw new Error(
      `No valid options data for ${normalizedSymbol} after quality filtering. The available options may have poor liquidity (wide spreads) or invalid IV values.`
    );
  }

  const atmIVAnalysis = calculateATMIV(cleanContracts, atmStrike);
  const ivDistribution = calculateIVDistribution(
    cleanContracts,
    atmIVAnalysis.atm_average_iv
  );
  const ivSkew = calculateIVSkew(cleanContracts, atmStrike);
  const termStructure = calculateTermStructure(cleanContracts, atmStrike);
  const tradingSignals = generateTradingSignals(
    ivDistribution,
    termStructure,
    ivSkew
  );
  const useCases = generateUseCases(ivDistribution, tradingSignals);

  return {
    underlying: normalizedSymbol,
    timestamp: new Date().toISOString(),
    current_price: currentPrice,
    atm_strike: atmStrike,
    atm_iv_analysis: atmIVAnalysis,
    iv_distribution: ivDistribution,
    iv_skew: ivSkew,
    term_structure: termStructure,
    trading_signals: tradingSignals,
    use_cases: useCases,
  };
}

export const ivAnalysisService = {
  getIVAnalysis,
};
