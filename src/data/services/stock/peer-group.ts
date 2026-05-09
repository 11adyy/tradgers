/**
 * @fileoverview Peer group analysis service.
 * Finds peer groups for stocks based on sector and market cap.
 * Provides trading peers and business peers for comparison.
 */

import { getYahooAuth } from "../../clients/yahoo-auth";
import { yahooFinanceService } from "../yahoo";
import { screenerService } from "./screener";
import { EquityQuery } from "../../types/screener";
import type { YahooAssetProfileModule } from "../../types/yahoo";
import type { YahooSummaryDetailModule } from "../../types/yahoo";
import { PEER_GROUP_CONFIG } from "../../config/technical-analysis";

interface TradingPeer {
  symbol: string;
  score: number;
}

interface BusinessPeer {
  symbol: string;
  name?: string;
  market_cap?: number;
  sector?: string;
  industry?: string;
}

interface PeerGroupData {
  source_sector?: string;
  source_industry?: string;
  source_market_cap?: number;
  trading_peers: TradingPeer[];
  business_peers: BusinessPeer[];
}

export interface PeerGroupResultSuccess {
  symbol: string;
  success: true;
  data: PeerGroupData;
}

export interface PeerGroupResultError {
  symbol: string;
  success: false;
  error: string;
}

export type PeerGroupResult = PeerGroupResultSuccess | PeerGroupResultError;

interface YahooRecommendationResponse {
  finance?: {
    result?: Array<{
      symbol: string;
      recommendedSymbols?: Array<{
        symbol: string;
        score: number;
      }>;
    }>;
    error?: {
      code: string;
      description: string;
    } | null;
  };
}

export class PeerGroupService {
  /**
   * Get trading-correlated peers from Yahoo's recommendationsbysymbol endpoint.
   * These are stocks that tend to trade together (correlation-based).
   */
  private async getTradingPeers(symbol: string): Promise<TradingPeer[]> {
    const url = `https://query1.finance.yahoo.com/v6/finance/recommendationsbysymbol/${symbol}`;

    try {
      // Try unauthenticated request first
      const response = await fetch(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
        },
      });

      if (response.ok) {
        const data = (await response.json()) as YahooRecommendationResponse;
        return this.parseTradingPeers(data);
      }

      // Fallback to authenticated request
      const yahooAuth = getYahooAuth();
      const result = await yahooAuth.get<YahooRecommendationResponse>(url);
      return this.parseTradingPeers(result.data);
    } catch {
      return [];
    }
  }

  private parseTradingPeers(data: YahooRecommendationResponse): TradingPeer[] {
    const result = data?.finance?.result?.[0];
    if (!result?.recommendedSymbols) return [];

    return result.recommendedSymbols.map(p => ({
      symbol: p.symbol,
      score: p.score,
    }));
  }

  /**
   * Get business peers using sector/industry classification + market cap tier.
   * These are true business comparables for fundamental analysis.
   * Only returns NYSE and NASDAQ listed stocks.
   */
  private async getBusinessPeers(
    symbol: string,
    sector: string,
    _industry: string,
    marketCap: number
  ): Promise<BusinessPeer[]> {
    const marketCapMin =
      marketCap * PEER_GROUP_CONFIG.MARKET_CAP_MIN_MULTIPLIER;
    const marketCapMax =
      marketCap * PEER_GROUP_CONFIG.MARKET_CAP_MAX_MULTIPLIER;

    // Build screener query: same sector + similar market cap
    const sectorQuery = new EquityQuery("EQ", ["sector", sector]);
    const marketCapQuery = new EquityQuery("BTWN", [
      "intradaymarketcap",
      marketCapMin,
      marketCapMax,
    ]);

    // Combine with AND
    const combinedQuery = new EquityQuery("AND", [sectorQuery, marketCapQuery]);

    try {
      // Run screener (already filters to NYSE/NASDAQ in screener.ts)
      const results = await screenerService.runScreener(
        combinedQuery,
        0,
        20,
        "intradaymarketcap",
        "DESC"
      );

      // Filter out the source symbol and map to BusinessPeer
      return results.quotes
        .filter(q => q.symbol.toUpperCase() !== symbol.toUpperCase())
        .slice(0, 10)
        .map(q => ({
          symbol: q.symbol,
          name: q.shortName || q.longName,
          market_cap: q.marketCap,
          sector: q.sector,
          industry: q.industry,
        }));
    } catch {
      return [];
    }
  }

  /**
   * Get peer group for a symbol.
   * Returns both trading-correlated peers and business peers.
   *
   * @param symbol - Stock ticker symbol
   * @returns Peer group data with trading and business peers
   */
  async getPeerGroup(symbol: string): Promise<PeerGroupResult> {
    const normalizedSymbol = symbol.toUpperCase();

    try {
      // Fetch source stock's sector, industry, and market cap
      const [profile, details] = await Promise.all([
        yahooFinanceService.fetchModule<YahooAssetProfileModule>(
          normalizedSymbol,
          "assetProfile"
        ),
        yahooFinanceService.fetchModule<YahooSummaryDetailModule>(
          normalizedSymbol,
          "summaryDetail"
        ),
      ]);

      const sector = profile?.sector;
      const industry = profile?.industry;
      const marketCap = details?.marketCap?.raw;

      // Fetch both peer types in parallel
      const [tradingPeers, businessPeers] = await Promise.all([
        this.getTradingPeers(normalizedSymbol),
        sector && marketCap
          ? this.getBusinessPeers(
              normalizedSymbol,
              sector,
              industry || "",
              marketCap
            )
          : Promise.resolve([]),
      ]);

      return {
        symbol: normalizedSymbol,
        success: true,
        data: {
          source_sector: sector,
          source_industry: industry,
          source_market_cap: marketCap,
          trading_peers: tradingPeers,
          business_peers: businessPeers,
        },
      };
    } catch (error) {
      return {
        symbol: normalizedSymbol,
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Unknown error fetching peer group",
      };
    }
  }
}

export const peerGroupService = new PeerGroupService();
