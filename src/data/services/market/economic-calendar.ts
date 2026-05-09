/**
 * @fileoverview Economic calendar service.
 * Scrapes and parses economic calendar data from Yahoo Finance.
 * Provides upcoming economic events and their impact on markets.
 */

import * as cheerio from "cheerio";
import { getYahooAuth } from "../../clients/yahoo-auth";
import { formatDateISO } from "../../utils/date";
import { createServiceLogger } from "../../utils/logger";

const log = createServiceLogger("YahooEconomicCalendarService");

export interface EconomicEvent {
  event: string;
  country: string;
  date: string; // ISO string
  actual?: string;
  consensus?: string;
  prior?: string;
  revisedFrom?: string;
}

export class YahooEconomicCalendarService {
  private baseUrl = "https://finance.yahoo.com/calendar/economic";

  async getEconomicEvents(
    startDate?: Date,
    endDate?: Date,
    countries?: string[]
  ): Promise<EconomicEvent[]> {
    const start = startDate || new Date();
    const end = endDate || new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);

    const events: EconomicEvent[] = [];
    const current = new Date(start);

    while (current <= end) {
      const dateStr = formatDateISO(current);

      try {
        const yahooAuth = getYahooAuth();
        const response = await yahooAuth.getHtml(this.baseUrl, {
          day: dateStr,
          offset: "0",
          size: "100",
        });

        if (response.status === 200 && response.text) {
          const dayEvents = this.parseHtml(response.text, dateStr);
          events.push(...dayEvents);
        }
      } catch (err) {
        log.error(`Error fetching for ${dateStr}`, err);
      }

      current.setDate(current.getDate() + 1);
    }

    if (countries && countries.length > 0) {
      const upperCountries = countries.map(c => c.toUpperCase());
      return events.filter(e =>
        upperCountries.includes(e.country.toUpperCase())
      );
    }

    return events;
  }

  private parseHtml(html: string, fallbackDateStr: string): EconomicEvent[] {
    const $ = cheerio.load(html);
    const events: EconomicEvent[] = [];

    const rows = $("table tbody tr");

    rows.each((_, element) => {
      const cols = $(element).find("td");
      if (cols.length < 5) return;

      const eventName = $(cols.get(0)).text().trim();
      if (!eventName || eventName === "Event") return;

      const country = $(cols.get(1)).text().trim();
      const time = $(cols.get(2)).text().trim();
      const actual = $(cols.get(4)).text().trim();
      const consensus = $(cols.get(5)).text().trim();
      const prior = $(cols.get(6)).text().trim();
      const revised = $(cols.get(7)).text().trim();

      const fullDate = `${fallbackDateStr} ${time}`;

      events.push({
        event: eventName,
        country,
        date: fullDate,
        actual: actual === "-" ? undefined : actual,
        consensus: consensus === "-" ? undefined : consensus,
        prior: prior === "-" ? undefined : prior,
        revisedFrom: revised === "-" ? undefined : revised,
      });
    });

    return events;
  }
}

export const yahooEconomicCalendarService = new YahooEconomicCalendarService();
