/**
 * @fileoverview Market-wide tool definitions.
 * Market indices, sectors, interest rates, commodities, economic calendar, correlation.
 */

import { z } from "zod";
import {
  marketIndicesService,
  sectorPerformanceService,
  interestRatesService,
} from "@data/services/market";
import { commodityService } from "@data/services/market/commodities";
import { YahooEconomicCalendarService } from "@data/services/market/economic-calendar";
import { correlationService } from "@data/services/market/correlation";
import type { CorrelationPeriod } from "@data/types/correlation";
import type { ToolDefinition } from "../types";

const economicCalendarService = new YahooEconomicCalendarService();

const emptySchema = z.object({});

const getMarketIndicesDef: ToolDefinition = {
  name: "get_market_indices",
  title: "Get Market Indices",
  description:
    "Get major US market indices with price, returns, and relative performance.",
  schema: emptySchema,
  handler: async () => marketIndicesService.getMarketIndices(),
};

const getSectorPerformanceDef: ToolDefinition = {
  name: "get_sector_performance",
  title: "Get Sector Performance",
  description:
    "Get sector ETF performance with returns, rankings, and rotation analysis.",
  schema: emptySchema,
  handler: async () => sectorPerformanceService.getSectorPerformance(),
};

const getInterestRatesDef: ToolDefinition = {
  name: "get_interest_rates",
  title: "Get Interest Rates",
  description: "Get Treasury yields, Fed policy, and yield curve data.",
  schema: emptySchema,
  handler: async () => interestRatesService.getInterestRates(),
};

const getCommodityCurrencyDataDef: ToolDefinition = {
  name: "get_commodity_currency_data",
  title: "Get Commodity Currency Data",
  description: "Get commodities and currency data with market signals.",
  schema: emptySchema,
  handler: async () => commodityService.getCommodityCurrencyData(),
};

const economicCalendarSchema = z.object({
  days_ahead: z.number().min(1).max(30).default(7).describe("Days to look ahead"),
  countries: z
    .array(z.string())
    .default(["US"])
    .describe("Country codes (e.g. US, CN, JP, GB, EU)"),
});

const getEconomicCalendarDef: ToolDefinition<
  z.infer<typeof economicCalendarSchema>
> = {
  name: "get_economic_calendar",
  title: "Get Economic Calendar",
  description: "Get upcoming economic releases.",
  schema: economicCalendarSchema,
  handler: async ({ days_ahead, countries }) => {
    const startDate = new Date();
    const endDate = new Date();
    endDate.setDate(endDate.getDate() + days_ahead);
    const events = await economicCalendarService.getEconomicEvents(
      startDate,
      endDate,
      countries
    );
    const byCountry: Record<string, Record<string, string[]>> = {};
    for (const e of events) {
      const country = e.country.toUpperCase();
      const dateKey = e.date.split(" ")[0] ?? e.date;
      if (!byCountry[country]) byCountry[country] = {};
      const countryData = byCountry[country];
      if (countryData && !countryData[dateKey]) countryData[dateKey] = [];
      countryData?.[dateKey]?.push(e.event);
    }
    return byCountry;
  },
};

const correlationSchema = z.object({
  symbols: z
    .array(z.string())
    .min(2)
    .max(50)
    .describe("Stock symbols (up to 50)"),
  period: z
    .enum(["1w", "1mo", "3mo", "6mo", "1y", "2y"])
    .default("3mo")
    .describe("Time period"),
});

const getCorrelationMatrixDef: ToolDefinition<
  z.infer<typeof correlationSchema>
> = {
  name: "get_correlation_matrix",
  title: "Get Correlation Matrix",
  description: "Calculate correlation matrix for multiple symbols.",
  schema: correlationSchema,
  handler: async ({ symbols, period }) =>
    correlationService.getCorrelationMatrix(
      symbols,
      period as CorrelationPeriod
    ),
};

export const MARKET_TOOLS: ReadonlyArray<ToolDefinition<unknown, unknown>> = [
  getMarketIndicesDef,
  getSectorPerformanceDef,
  getInterestRatesDef,
  getCommodityCurrencyDataDef,
  getEconomicCalendarDef as ToolDefinition<unknown, unknown>,
  getCorrelationMatrixDef as ToolDefinition<unknown, unknown>,
];
