/**
 * @fileoverview Put/call ratio analysis service.
 * Calculates put/call ratio from options volume and open interest.
 * Provides sentiment interpretation and trading signals based on PCR.
 */

import { getYahooOptionsData } from "./yahoo-options";
import type {
  PutCallRatioResult,
  SentimentInterpretation,
  TradingSignal,
} from "../../types/options";
import { formatDate } from "../../utils/date";
import {
  PUT_CALL_RATIO_THRESHOLDS,
  type PutCallRatioSymbolThresholds,
} from "../../config/technical-analysis";

export interface GetPutCallRatioParams {
  underlying: string;
  expirationGte?: string;
  expirationLte?: string;
  nearTermOnly?: boolean;
}

const DEFAULT_THRESHOLDS: PutCallRatioSymbolThresholds = {
  extreme_bearish: 1.5,
  bearish: 1.2,
  neutral_low: 0.7,
  neutral_high: 1.2,
  bullish: 0.7,
  extreme_bullish: 0.5,
};

function getThresholds(symbol: string): PutCallRatioSymbolThresholds {
  const upperSymbol = symbol.toUpperCase();
  return (
    PUT_CALL_RATIO_THRESHOLDS[upperSymbol] ??
    PUT_CALL_RATIO_THRESHOLDS["DEFAULT"] ??
    DEFAULT_THRESHOLDS
  );
}

function interpretSentiment(
  ratio: number,
  symbol: string
): SentimentInterpretation {
  const thresholds = getThresholds(symbol);

  if (ratio > thresholds.neutral_high) return "bearish_sentiment";
  if (ratio < thresholds.neutral_low) return "bullish_sentiment";
  return "neutral_sentiment";
}

function generateSignal(ratio: number, symbol: string): TradingSignal {
  const thresholds = getThresholds(symbol);

  if (ratio > thresholds.extreme_bearish) return "extreme_bearish";
  if (ratio > thresholds.bearish) return "bearish";
  if (ratio < thresholds.extreme_bullish) return "extreme_bullish";
  if (ratio < thresholds.bullish) return "bullish";
  return "neutral";
}

function generateCombinedAssessment(
  oiSignal: TradingSignal,
  volumeSignal?: TradingSignal
): string {
  if (!volumeSignal) {
    return getCombinedMessageForOiOnly(oiSignal);
  }

  if (oiSignal === volumeSignal) {
    return `Both open interest and volume indicate ${oiSignal} sentiment. Strong ${oiSignal} positioning.`;
  }

  const oiStrength = getSignalStrength(oiSignal);
  const volStrength = getSignalStrength(volumeSignal);

  if (Math.abs(oiStrength - volStrength) <= 1) {
    return `Open interest shows ${oiSignal} while volume shows ${volumeSignal}. Slight divergence - monitor for confirmation.`;
  }

  return `Mixed signals - open interest ${oiSignal} but volume ${volumeSignal}. Watch for changes in positioning.`;
}

function getCombinedMessageForOiOnly(signal: TradingSignal): string {
  switch (signal) {
    case "extreme_bearish":
      return "Extreme bearish positioning. High put/call ratio may indicate crowded short - potential contrarian bullish signal.";
    case "bearish":
      return "Bearish positioning in open interest. Market participants hedging or speculating on downside.";
    case "extreme_bullish":
      return "Extreme bullish positioning. Low put/call ratio may indicate complacency - potential contrarian bearish signal.";
    case "bullish":
      return "Bullish positioning in open interest. Market participants optimistic on upside.";
    default:
      return "Neutral positioning. No strong directional bias in options flow.";
  }
}

function getSignalStrength(signal: TradingSignal): number {
  switch (signal) {
    case "extreme_bearish":
      return -2;
    case "bearish":
      return -1;
    case "neutral":
      return 0;
    case "bullish":
      return 1;
    case "extreme_bullish":
      return 2;
  }
}

function calculateDivergence(
  oiSignal: TradingSignal,
  volumeSignal?: TradingSignal
): { divergence: boolean; explanation: string } | undefined {
  if (!volumeSignal) return undefined;

  const oiStrength = getSignalStrength(oiSignal);
  const volStrength = getSignalStrength(volumeSignal);
  const hasDivergence =
    Math.sign(oiStrength) !== Math.sign(volStrength) &&
    oiStrength !== 0 &&
    volStrength !== 0;

  if (!hasDivergence) {
    return {
      divergence: false,
      explanation: "Open interest and volume are aligned in direction.",
    };
  }

  const oiBias = oiStrength < 0 ? "bearish" : "bullish";
  const volBias = volStrength < 0 ? "bearish" : "bullish";

  return {
    divergence: true,
    explanation: `Open interest shows ${oiBias} positioning but volume shows ${volBias} activity today. This may indicate a shift in sentiment.`,
  };
}

function safeRatio(numerator: number, denominator: number): number {
  if (denominator === 0) return 0;
  return Math.round((numerator / denominator) * 1000) / 1000;
}

/** Minimum contracts needed for reliable P/C ratio analysis */
const MIN_CONTRACTS_FOR_RELIABLE_PCR = 20;

export async function getPutCallRatio(
  params: GetPutCallRatioParams
): Promise<PutCallRatioResult> {
  // Validate symbol format
  const symbolRegex = /^[A-Z]{1,5}$/;
  const normalizedSymbol = params.underlying.toUpperCase().trim();
  if (!symbolRegex.test(normalizedSymbol)) {
    throw new Error(
      `Invalid symbol format: "${params.underlying}". Expected 1-5 uppercase letters (e.g., AAPL, SPY).`
    );
  }

  // Validate date range if both provided
  if (params.expirationGte && params.expirationLte) {
    if (new Date(params.expirationGte) > new Date(params.expirationLte)) {
      throw new Error(
        `Invalid date range: expiration_gte (${params.expirationGte}) must be before expiration_lte (${params.expirationLte}).`
      );
    }
  }

  const today = new Date();
  const nearTermDays = 30;

  let expirationGte = params.expirationGte;
  let expirationLte = params.expirationLte;

  if (params.nearTermOnly !== false) {
    if (!expirationGte) {
      expirationGte = formatDate(today);
    }
    if (!expirationLte) {
      const nearTermEnd = new Date(today);
      nearTermEnd.setDate(nearTermEnd.getDate() + nearTermDays);
      expirationLte = formatDate(nearTermEnd);
    }
  }

  // Fetch all options data from Yahoo Finance
  const yahooData = await getYahooOptionsData(
    normalizedSymbol,
    expirationGte,
    expirationLte
  );

  if (
    !yahooData.hasOiData &&
    yahooData.putCount === 0 &&
    yahooData.callCount === 0
  ) {
    throw new Error(
      `No options found for ${normalizedSymbol} in the specified date range. Try widening the expiration range or check if the symbol has listed options.`
    );
  }

  // Warn if insufficient data for reliable statistics
  const totalContracts = yahooData.putCount + yahooData.callCount;
  const dataQualityNote =
    totalContracts < MIN_CONTRACTS_FOR_RELIABLE_PCR
      ? `Warning: Only ${totalContracts} contracts analyzed. Results may be unreliable (recommend ${MIN_CONTRACTS_FOR_RELIABLE_PCR}+ contracts).`
      : undefined;

  const oiRatio = safeRatio(yahooData.putOi, yahooData.callOi);
  const oiInterpretation = interpretSentiment(oiRatio, normalizedSymbol);
  const oiSignal = generateSignal(oiRatio, normalizedSymbol);

  let volumeSection: PutCallRatioResult["volume"] | undefined;
  let volumeSignal: TradingSignal | undefined;

  if (
    yahooData.hasVolumeData &&
    (yahooData.putVolume > 0 || yahooData.callVolume > 0)
  ) {
    const volRatio = safeRatio(yahooData.putVolume, yahooData.callVolume);
    const volInterpretation = interpretSentiment(volRatio, normalizedSymbol);
    volumeSignal = generateSignal(volRatio, normalizedSymbol);

    volumeSection = {
      put_volume: yahooData.putVolume,
      call_volume: yahooData.callVolume,
      put_call_ratio: volRatio,
      interpretation: volInterpretation,
      note: "Today's daily volume from Yahoo Finance",
    };
  }

  const combinedAssessment = generateCombinedAssessment(oiSignal, volumeSignal);
  const divergenceInfo = calculateDivergence(oiSignal, volumeSignal);

  const result: PutCallRatioResult = {
    underlying: normalizedSymbol,
    timestamp: new Date().toISOString(),
    date_range: {
      start: expirationGte ?? formatDate(today),
      end: expirationLte ?? "all",
    },
    contracts_analyzed: {
      total_puts: yahooData.putCount,
      total_calls: yahooData.callCount,
    },
    open_interest: {
      put_oi: yahooData.putOi,
      call_oi: yahooData.callOi,
      put_call_ratio: oiRatio,
      interpretation: oiInterpretation,
    },
    signal: {
      oi_signal: oiSignal,
      volume_signal: volumeSignal,
      combined_assessment: dataQualityNote
        ? `${combinedAssessment} [Note: ${dataQualityNote}]`
        : combinedAssessment,
    },
  };

  if (volumeSection) {
    result.volume = volumeSection;
  }

  if (divergenceInfo) {
    result.context = {
      oi_vs_volume_divergence: divergenceInfo.divergence,
      divergence_explanation: divergenceInfo.explanation,
    };
  }

  return result;
}

export const putCallRatioService = {
  getPutCallRatio,
};
