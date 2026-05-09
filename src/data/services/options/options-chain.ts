/**
 * @fileoverview Options chain service.
 * Provides methods for fetching and processing options chain data.
 * Includes filtering, sorting, and analysis of options contracts.
 */

import {
  getOptionsSnapshots,
  getStockQuote,
  type OptionsSnapshotsParams,
} from "./alpaca-options";
import type {
  AlpacaOptionSnapshot,
  OptionsContract,
  OptionsChainResult,
  OptionsChainSummary,
  DataQualityIndicators,
} from "../../types/options";
import {
  parseOptionSymbol,
  calculateMid,
  calculateSpreadPct,
} from "../../utils/options-parser";
import { formatDate } from "../../utils/date";
import { liquidityWeightedIV } from "../../utils/options";
import { OPTIONS_CHAIN_CONFIG as DEFAULTS } from "../../config/technical-analysis";

export interface GetOptionsChainParams {
  underlying: string;
  expirationGte?: string;
  expirationLte?: string;
  strikeGte?: number;
  strikeLte?: number;
  optionType?: "call" | "put" | "all";
}

function transformSnapshot(
  symbol: string,
  snapshot: AlpacaOptionSnapshot
): OptionsContract | null {
  const parsed = parseOptionSymbol(symbol);
  if (!parsed) {
    return null;
  }

  const bid = snapshot.latestQuote?.bp ?? 0;
  const ask = snapshot.latestQuote?.ap ?? 0;
  const mid = calculateMid(bid, ask);
  const spreadPct = calculateSpreadPct(bid, ask, mid);
  const iv = snapshot.impliedVolatility ?? 0;

  return {
    symbol,
    type: parsed.type,
    strike: parsed.strike,
    expiration: parsed.expiration,
    bid,
    ask,
    mid: Math.round(mid * 100) / 100,
    last_price: snapshot.latestTrade?.p ?? 0,
    spread_pct: Math.round(spreadPct * 100) / 100,
    iv: Math.round(iv * 10000) / 10000,
    iv_pct: Math.round(iv * 10000) / 100,
    delta: snapshot.greeks?.delta ?? 0,
    gamma: snapshot.greeks?.gamma ?? 0,
    theta: snapshot.greeks?.theta ?? 0,
    vega: snapshot.greeks?.vega ?? 0,
    open_interest: snapshot.openInterest ?? 0,
    last_updated:
      snapshot.latestQuote?.t ??
      snapshot.latestTrade?.t ??
      new Date().toISOString(),
  };
}

function calculateSummary(contracts: OptionsContract[]): OptionsChainSummary {
  const calls = contracts.filter(c => c.type === "call");
  const puts = contracts.filter(c => c.type === "put");

  const avgCallIv = liquidityWeightedIV(calls);
  const avgPutIv = liquidityWeightedIV(puts);

  const totalCallOi = calls.reduce((sum, c) => sum + c.open_interest, 0);
  const totalPutOi = puts.reduce((sum, c) => sum + c.open_interest, 0);

  const putCallRatioByCount = calls.length > 0 ? puts.length / calls.length : 0;
  const putCallRatioByOi = totalCallOi > 0 ? totalPutOi / totalCallOi : 0;

  return {
    total_call_contracts: calls.length,
    total_put_contracts: puts.length,
    total_call_oi: totalCallOi,
    total_put_oi: totalPutOi,
    avg_call_iv: Math.round(avgCallIv * 10000) / 10000,
    avg_put_iv: Math.round(avgPutIv * 10000) / 10000,
    put_call_ratio_by_count: Math.round(putCallRatioByCount * 100) / 100,
    put_call_ratio_by_oi: Math.round(putCallRatioByOi * 1000) / 1000,
  };
}

function assessDataQuality(
  contracts: OptionsContract[]
): DataQualityIndicators {
  const notes: string[] = [];

  const liquidContracts = contracts.filter(
    c => c.spread_pct < DEFAULTS.LIQUID_SPREAD_THRESHOLD
  );
  const liquidCount = liquidContracts.length;

  const hasSufficientData =
    contracts.length >= DEFAULTS.MIN_CONTRACTS_FOR_RELIABLE_STATS;
  if (!hasSufficientData) {
    notes.push(
      `Only ${contracts.length} contracts available. Statistics may be unreliable (recommend ${DEFAULTS.MIN_CONTRACTS_FOR_RELIABLE_STATS}+).`
    );
  }

  const liquidityRatio =
    contracts.length > 0 ? liquidCount / contracts.length : 0;
  if (liquidityRatio < 0.5) {
    notes.push(
      `Only ${Math.round(liquidityRatio * 100)}% of contracts are liquid (spread < ${DEFAULTS.LIQUID_SPREAD_THRESHOLD}%). Consider wider bid-ask spreads when trading.`
    );
  }

  let staleDataWarning = false;
  const now = new Date();
  const staleThreshold = DEFAULTS.STALE_DATA_HOURS * 60 * 60 * 1000;

  for (const c of contracts) {
    if (c.last_updated) {
      const updateTime = new Date(c.last_updated);
      if (now.getTime() - updateTime.getTime() > staleThreshold) {
        staleDataWarning = true;
        break;
      }
    }
  }

  if (staleDataWarning) {
    notes.push(
      "Some contracts have not been updated recently. Data may be stale."
    );
  }

  const contractsWithGreeks = contracts.filter(c => c.gamma > 0.0001);
  if (contractsWithGreeks.length < contracts.length * 0.8) {
    notes.push(
      "Many contracts are missing Greeks data. Delta-based analysis may be incomplete."
    );
  }

  if (notes.length === 0) {
    notes.push(
      "Data quality is good. Sufficient liquid contracts for reliable analysis."
    );
  }

  return {
    has_sufficient_data: hasSufficientData,
    liquid_contracts_count: liquidCount,
    stale_data_warning: staleDataWarning,
    data_quality_notes: notes,
  };
}

export async function getOptionsChain(
  params: GetOptionsChainParams
): Promise<OptionsChainResult> {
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

  if (params.strikeGte !== undefined && params.strikeLte !== undefined) {
    if (params.strikeGte > params.strikeLte) {
      throw new Error(
        `Invalid strike range: strike_gte (${params.strikeGte}) must be less than strike_lte (${params.strikeLte}).`
      );
    }
  }

  let { expirationGte, expirationLte, strikeGte, strikeLte } = params;

  if (!expirationGte && !expirationLte) {
    const today = new Date();
    const futureDate = new Date();
    futureDate.setDate(today.getDate() + DEFAULTS.EXPIRATION_DAYS);
    expirationGte = formatDate(today);
    expirationLte = formatDate(futureDate);
  }

  if (strikeGte === undefined && strikeLte === undefined) {
    const currentPrice = await getStockQuote(params.underlying);
    if (currentPrice && currentPrice > 0) {
      strikeGte = Math.round(currentPrice * (1 - DEFAULTS.STRIKE_RANGE_PCT));
      strikeLte = Math.round(currentPrice * (1 + DEFAULTS.STRIKE_RANGE_PCT));
    }
  }

  const apiParams: OptionsSnapshotsParams = {
    expirationGte,
    expirationLte,
    strikeGte,
    strikeLte,
  };

  if (params.optionType && params.optionType !== "all") {
    apiParams.type = params.optionType;
  }

  const snapshots = await getOptionsSnapshots(params.underlying, apiParams);

  if (Object.keys(snapshots).length === 0) {
    return {
      underlying: normalizedSymbol,
      timestamp: new Date().toISOString(),
      contracts_count: 0,
      summary: {
        total_call_contracts: 0,
        total_put_contracts: 0,
        total_call_oi: 0,
        total_put_oi: 0,
        avg_call_iv: 0,
        avg_put_iv: 0,
        put_call_ratio_by_count: 0,
        put_call_ratio_by_oi: 0,
      },
      data_quality: {
        has_sufficient_data: false,
        liquid_contracts_count: 0,
        stale_data_warning: false,
        data_quality_notes: [
          `No options data found for ${normalizedSymbol} in the specified range. Try widening the expiration or strike range.`,
        ],
      },
      contracts: [],
    };
  }

  const contracts: OptionsContract[] = [];
  for (const [symbol, snapshot] of Object.entries(snapshots)) {
    const contract = transformSnapshot(symbol, snapshot);
    if (contract) {
      if (
        !params.optionType ||
        params.optionType === "all" ||
        contract.type === params.optionType
      ) {
        contracts.push(contract);
      }
    }
  }

  contracts.sort((a, b) => {
    const expCompare = a.expiration.localeCompare(b.expiration);
    if (expCompare !== 0) return expCompare;
    const strikeCompare = a.strike - b.strike;
    if (strikeCompare !== 0) return strikeCompare;
    return a.type.localeCompare(b.type);
  });

  const summary = calculateSummary(contracts);
  const dataQuality = assessDataQuality(contracts);

  return {
    underlying: normalizedSymbol,
    timestamp: new Date().toISOString(),
    contracts_count: contracts.length,
    summary,
    data_quality: dataQuality,
    contracts,
  };
}

export const optionsChainService = {
  getOptionsChain,
};
