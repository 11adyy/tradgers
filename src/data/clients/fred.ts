/**
 * @fileoverview FRED (Federal Reserve Economic Data) API client.
 * Provides methods for fetching economic indicators, interest rates, and calendar data.
 * Uses rate limiting to respect FRED API constraints.
 */

import pLimit from "p-limit";
import { getConfig, FRED_BASE_URL } from "../config";
import { fredHttpClient } from "../http/resilient-client";
import { createServiceLogger } from "../utils/logger";

const log = createServiceLogger("FredClient");

interface FredObservationsResponse {
  observations?: Array<{ date: string; value: string }>;
  error_code?: number;
  error_message?: string;
}

export class FredClient {
  private apiKey: string;
  private rateLimiter: ReturnType<typeof pLimit>;

  constructor() {
    const config = getConfig();
    const rawKey = config.FRED_API_KEY;

    this.apiKey = rawKey.trim().replace(/^["']|["']$/g, "");

    if (!/^[a-f0-9]{32}$/i.test(this.apiKey)) {
      log.warn(
        "API key format may be invalid. Expected 32 alphanumeric characters."
      );
    }

    this.rateLimiter = pLimit(10);
  }

  private validateResponse(
    data: { error_code?: number; error_message?: string },
    context: string
  ): void {
    if (data.error_code) {
      throw new Error(
        `FRED API Error (${context}): ${data.error_message || "Unknown error"} (Code: ${data.error_code})`
      );
    }
  }

  private safeParseFloat(
    value: string | number | null | undefined
  ): number | null {
    if (
      value === "." ||
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return null;
    }
    const parsed = parseFloat(String(value));
    return isNaN(parsed) ? null : parsed;
  }

  async getObservationsInRange(
    seriesId: string,
    startDate: string,
    endDate: string
  ): Promise<Array<{ date: string; value: number }>> {
    return this.rateLimiter(async () => {
      const url = new URL(`${FRED_BASE_URL}/series/observations`);
      url.searchParams.set("series_id", seriesId);
      url.searchParams.set("api_key", this.apiKey);
      url.searchParams.set("file_type", "json");
      url.searchParams.set("sort_order", "desc");
      url.searchParams.set("observation_start", startDate);
      url.searchParams.set("observation_end", endDate);

      const data = await fredHttpClient.fetch<FredObservationsResponse>(
        url.toString()
      );
      this.validateResponse(data, `series/${seriesId}`);

      if (!data.observations) {
        throw new Error(
          `Unexpected API response for series ${seriesId}: missing observations array`
        );
      }

      return data.observations
        .map(obs => ({
          date: obs.date,
          value: this.safeParseFloat(obs.value),
        }))
        .filter(
          (obs): obs is { date: string; value: number } => obs.value !== null
        );
    });
  }
}

export const fredClient = new FredClient();
