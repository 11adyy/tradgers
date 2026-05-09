/**
 * @fileoverview Stock screener service.
 * Provides stock screening capabilities using Yahoo Finance.
 * Supports complex queries with multiple criteria and operators.
 */

import { getYahooAuth } from "../../clients/yahoo-auth";
import {
  EquityQuery,
  type ScreenerRequest,
  type ScreenerResponse,
  type ScreenerResultFormatted,
} from "../../types/screener";
import { createServiceLogger } from "../../utils/logger";

const log = createServiceLogger("ScreenerService");

type QueryOperand = string | number | QueryObject;

interface QueryObject {
  operator: string;
  operands: QueryOperand[];
}

const YAHOO_SCREENER_URL =
  "https://query1.finance.yahoo.com/v1/finance/screener";

export function convertToEquityQuery(obj: QueryObject): EquityQuery {
  if (
    !obj ||
    typeof obj !== "object" ||
    !obj.operator ||
    !Array.isArray(obj.operands)
  ) {
    throw new Error("Invalid query format");
  }

  const operands = obj.operands.map(
    (operand): string | number | EquityQuery => {
      if (operand && typeof operand === "object" && "operator" in operand) {
        return convertToEquityQuery(operand as QueryObject);
      }
      return operand as string | number;
    }
  );

  return new EquityQuery(obj.operator, operands);
}

export class ScreenerService {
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
      sortField: sortField || "ticker",
      sortType: sortType || "DESC",
      quoteType: "EQUITY",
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
    } catch (primaryError) {
      log.warn("Unauthenticated screener request failed; falling back to authenticated session", {
        error:
          primaryError instanceof Error
            ? primaryError.message
            : String(primaryError),
      });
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

    const cleanedQuotes = screenerResult.quotes.map(quote => {
      const clean = { ...quote };
      const excludeFields = [
        "language",
        "region",
        "quoteType",
        "typeDisp",
        "quoteSourceName",
        "triggerable",
        "customPriceAlertConfidence",
        "priceHint",
        "firstTradeDateMilliseconds",
        "postMarketChangePercent",
        "postMarketTime",
        "postMarketPrice",
        "postMarketChange",
        "regularMarketTime",
        "market",
        "messageBoardId",
        "fullExchangeName",
        "sourceInterval",
        "exchangeDataDelayedBy",
        "exchangeTimezoneName",
        "exchangeTimezoneShortName",
        "gmtOffSetMilliseconds",
        "esgPopulated",
        "tradeable",
        "cryptoTradeable",
        "bid",
        "bidSize",
        "ask",
        "askSize",
        "corporateActions",
      ];

      excludeFields.forEach(field => delete clean[field]);

      // Convert timestamps to readable dates
      const dateFields = [
        "dividendDate",
        "earningsTimestamp",
        "earningsTimestampStart",
        "earningsTimestampEnd",
        "earningsCallTimestampStart",
        "earningsCallTimestampEnd",
      ];

      dateFields.forEach(field => {
        const val = clean[field];
        if (typeof val === "number") {
          clean[field + "Fmt"] = new Date(val * 1000)
            .toISOString()
            .split("T")[0];
        }
      });

      return clean;
    });

    return {
      total: screenerResult.total,
      count: screenerResult.count,
      offset: screenerResult.start,
      quotes: cleanedQuotes,
      criteria: {
        sortField:
          screenerResult.criteriaMeta?.sortField || sortField || "ticker",
        sortType: screenerResult.criteriaMeta?.sortType || sortType || "DESC",
        query: screenerResult.rawCriteria || query.toString(),
      },
    };
  }
}

export const screenerService = new ScreenerService();
