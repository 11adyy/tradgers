/**
 * @fileoverview Company profile service.
 * Fetches company profile information from Yahoo Finance.
 * Provides business summary, sector, industry, and company details.
 */

import { yahooFinanceService } from "../yahoo";
import { batchProcessSymbols } from "../../utils/batch-processor";
import type { CompanyProfileResult } from "../../types/results";
import type { YahooAssetProfileModule } from "../../types/yahoo";

/**
 * Service for fetching company profile information from Yahoo Finance.
 * Provides detailed company information including business summary, sector,
 * industry, employees, executives, and contact details.
 */
export class CompanyProfileService {
  /**
   * Fetch company profile for a single symbol.
   *
   * @param symbol - Stock ticker symbol (already normalized to uppercase)
   * @returns Company profile data from Yahoo Finance
   * @throws Error if unable to fetch data or module not found
   */
  private async fetchSingleProfile(
    symbol: string
  ): Promise<YahooAssetProfileModule> {
    return await yahooFinanceService.fetchModule<YahooAssetProfileModule>(
      symbol,
      "assetProfile"
    );
  }

  /**
   * Get comprehensive company profile information for multiple symbols.
   *
   * @param symbols - Array of stock ticker symbols (1-5)
   * @returns Array of results with success/error status per symbol
   */
  async getCompanyProfiles(symbols: string[]): Promise<CompanyProfileResult[]> {
    return batchProcessSymbols(symbols, async symbol => {
      return await this.fetchSingleProfile(symbol);
    });
  }
}

export const companyProfileService = new CompanyProfileService();
