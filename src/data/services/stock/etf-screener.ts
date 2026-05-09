/**
 * @fileoverview ETF screener service.
 * Provides ETF screening capabilities using Yahoo Finance.
 * Filters ETFs by sector, leverage, and other criteria.
 */

import { getYahooAuth } from "../../clients/yahoo-auth";
import {
  EquityQuery,
  type ScreenerRequest,
  type ScreenerResponse,
  type ScreenerResultFormatted,
} from "../../types/screener";

const YAHOO_SCREENER_URL =
  "https://query1.finance.yahoo.com/v1/finance/screener";

export class EtfScreenerService {
  async runScreener(
    query: EquityQuery,
    offset: number = 0,
    size: number = 25,
    sortField?: string,
    sortType?: "ASC" | "DESC"
  ): Promise<ScreenerResultFormatted> {
    if (!query) {
      throw new Error("Query must be provided");
    }

    if (size > 250) {
      throw new Error(
        "Yahoo Finance limits query size to 250, reduce size parameter"
      );
    }

    const params = {
      corsDomain: "finance.yahoo.com",
      formatted: "false",
      lang: "en-US",
      region: "US",
    };

    const usRegionQuery = new EquityQuery("EQ", ["region", "us"]);
    const exchangeQuery = new EquityQuery("IS-IN", [
      "exchange",
      "NMS",
      "NYQ",
      "NAS",
      "NCM",
      "NGM",
      "ASE",
      "PCX",
    ]);
    const finalQuery = new EquityQuery("AND", [
      query,
      usRegionQuery,
      exchangeQuery,
    ]);
    const queryDict = finalQuery.toDict();

    const requestBody: ScreenerRequest = {
      offset: offset,
      size: size,
      sortField: sortField || "fundnetassets",
      sortType: sortType || "DESC",
      quoteType: "ETF",
      query: queryDict,
      userId: "",
      userIdType: "guid",
    };

    let response: ScreenerResponse;

    try {
      const result = await fetch(
        YAHOO_SCREENER_URL + "?" + new URLSearchParams(params).toString(),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "User-Agent":
              "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
          },
          body: JSON.stringify(requestBody),
        }
      );

      if (!result.ok) {
        throw new Error(`HTTP ${result.status}`);
      }

      response = (await result.json()) as ScreenerResponse;
    } catch (error) {
      const yahooAuth = getYahooAuth();
      const result = await yahooAuth.post<ScreenerResponse, ScreenerRequest>(
        YAHOO_SCREENER_URL,
        requestBody,
        params
      );
      response = result.data;
    }

    if (response.finance.error) {
      throw new Error(
        `Yahoo Finance API error: ${response.finance.error.description} (${response.finance.error.code})`
      );
    }

    const screenerResult = response.finance.result[0];

    if (!screenerResult) {
      throw new Error("No results returned from Yahoo Finance screener");
    }

    return {
      total: screenerResult.total,
      count: screenerResult.count,
      offset: screenerResult.start,
      quotes: screenerResult.quotes,
      criteria: {
        sortField:
          screenerResult.criteriaMeta?.sortField ||
          sortField ||
          "fundnetassets",
        sortType: screenerResult.criteriaMeta?.sortType || sortType || "DESC",
        query: screenerResult.rawCriteria || "",
      },
    };
  }
}

export const etfScreenerService = new EtfScreenerService();
