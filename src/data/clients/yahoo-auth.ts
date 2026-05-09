/**
 * @fileoverview Yahoo Finance authentication client.
 * Handles cookie-based authentication with automatic crumb management.
 */

import { requests } from "@ossiana/node-libcurl";
import type { ZodSchema } from "zod";
import { createServiceLogger } from "../utils/logger";
import { ExternalAPIError } from "../errors";
import type {
  YahooResponse,
  CookieEntry,
  CookieMapEntry,
  HttpResponse,
} from "./yahoo-auth-types";
import { safeJsonParse, validateWithSchema } from "./yahoo-auth-utils";

const log = createServiceLogger("YahooAuth");

type LibcurlSession = ReturnType<typeof requests.session>;

export class YahooFinanceAuth {
  private cookie: string | null = null;
  private crumb: string | null = null;
  private session: LibcurlSession;
  private requestQueue: Promise<unknown> = Promise.resolve();

  constructor() {
    this.session = requests.session({
      redirect: true,
      ja3: "auto",
      akamai: "auto",
      autoSortRequestHeaders: true,
      requestType: "fetch",
      defaultRequestHeaders: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
        "Accept-Encoding": "gzip, deflate, br",
        DNT: "1",
        Connection: "keep-alive",
        "Upgrade-Insecure-Requests": "1",
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "none",
        "Sec-Fetch-User": "?1",
      },
    });
  }

  private isCookieEntryArray(value: unknown): value is CookieEntry[] {
    return (
      Array.isArray(value) &&
      value.length > 0 &&
      typeof value[0] === "object" &&
      value[0] !== null &&
      "key" in value[0] &&
      "value" in value[0]
    );
  }

  private async getCookie(): Promise<boolean> {
    if (this.cookie) return true;

    try {
      await this.session.get("https://finance.yahoo.com");
      const cookies: unknown = this.session.getCookies("yahoo.com");
      if (cookies) {
        const cookieMap: unknown = this.session.getCookiesMap("yahoo.com");
        if (cookieMap instanceof Map) {
          const a3Cookie = cookieMap.get("A3");
          if (
            a3Cookie &&
            typeof a3Cookie === "object" &&
            a3Cookie !== null &&
            "value" in a3Cookie
          ) {
            this.cookie = `A3=${(a3Cookie as CookieMapEntry).value}`;
            return true;
          }
        }

        if (this.isCookieEntryArray(cookies)) {
          this.cookie = cookies.map(c => `${c.key}=${c.value}`).join("; ");
          return true;
        } else if (typeof cookies === "string" && cookies.length > 0) {
          this.cookie = cookies;
          return true;
        }
      }
      return false;
    } catch (error) {
      log.error("Error getting cookie", error);
      return false;
    }
  }

  private async getCrumb(): Promise<string | null> {
    if (this.crumb) {
      return this.crumb;
    }

    if (!(await this.getCookie())) {
      return null;
    }

    try {
      const response: HttpResponse = await this.session.get(
        "https://query1.finance.yahoo.com/v1/test/getcrumb"
      );
      if (
        response.status === 200 &&
        response.text &&
        !response.text.includes("<html>")
      ) {
        this.crumb = response.text.trim();
        return this.crumb;
      }
      return null;
    } catch (error) {
      log.error("Error getting crumb", error);
      return null;
    }
  }

  async getCookieAndCrumb(): Promise<{
    cookie: string | null;
    crumb: string | null;
  }> {
    const crumb = await this.getCrumb();
    return {
      cookie: this.cookie,
      crumb: crumb,
    };
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const result = this.requestQueue.then(fn, fn);
    this.requestQueue = result.catch((error: unknown) => {
      log.warn("Request queue error suppressed", {
        error: error instanceof Error ? error.message : String(error),
      });
    });
    return result;
  }

  async get<T = unknown>(
    url: string,
    params: Record<string, string> = {},
    schema?: ZodSchema<T>
  ): Promise<YahooResponse<T>> {
    return this.enqueue(async () => {
      const { crumb } = await this.getCookieAndCrumb();

      const requestParams: Record<string, string> = { ...params };
      if (crumb) {
        requestParams.crumb = crumb;
      }

      const response: HttpResponse = await this.session.get(url, {
        params: requestParams,
      });

      let rawData: unknown;
      let text: string | undefined;

      if (response.data && typeof response.data === "string") {
        text = response.data;
        const parseResult = safeJsonParse(text);
        if (parseResult.success) {
          rawData = parseResult.data;
        } else {
          log.warn("Failed to parse response as JSON", {
            url,
            error: parseResult.error,
          });
          throw new ExternalAPIError(
            "yahoo",
            response.status,
            `Invalid JSON response: ${parseResult.error}`
          );
        }
      } else if (response.text) {
        text = response.text;
        const parseResult = safeJsonParse(text);
        if (parseResult.success) {
          rawData = parseResult.data;
        } else {
          log.warn("Failed to parse response as JSON", {
            url,
            error: parseResult.error,
          });
          throw new ExternalAPIError(
            "yahoo",
            response.status,
            `Invalid JSON response: ${parseResult.error}`
          );
        }
      } else {
        rawData = response.json;
      }

      const data = validateWithSchema<T>(rawData, schema, response.status);

      return {
        status: response.status,
        data,
        text,
      };
    });
  }

  async getHtml(
    url: string,
    params: Record<string, string> = {}
  ): Promise<{ status: number; text: string }> {
    return this.enqueue(async () => {
      const { crumb } = await this.getCookieAndCrumb();

      const requestParams: Record<string, string> = { ...params };
      if (crumb) {
        requestParams.crumb = crumb;
      }

      const response: HttpResponse = await this.session.get(url, {
        params: requestParams,
      });

      let text = "";
      if (response.data && typeof response.data === "string") {
        text = response.data;
      } else if (response.text) {
        text = response.text;
      }

      return {
        status: response.status,
        text,
      };
    });
  }

  async post<T = unknown, B extends object = object>(
    url: string,
    body: B,
    params: Record<string, string> = {},
    schema?: ZodSchema<T>
  ): Promise<YahooResponse<T>> {
    return this.enqueue(async () => {
      const { crumb } = await this.getCookieAndCrumb();
      const requestParams: Record<string, string> = { ...params };
      if (crumb) {
        requestParams.crumb = crumb;
      }

      const response: HttpResponse = await this.session.post(url, {
        params: requestParams,
        json: body,
        headers: {
          "Content-Type": "application/json",
        },
      });

      let rawData: unknown;
      let text: string | undefined;

      if (response.data && typeof response.data === "string") {
        text = response.data;
        const parseResult = safeJsonParse(text);
        if (parseResult.success) {
          rawData = parseResult.data;
        } else {
          log.warn("Failed to parse response as JSON", {
            url,
            error: parseResult.error,
          });
          throw new ExternalAPIError(
            "yahoo",
            response.status,
            `Invalid JSON response: ${parseResult.error}`
          );
        }
      } else if (response.text) {
        text = response.text;
        const parseResult = safeJsonParse(text);
        if (parseResult.success) {
          rawData = parseResult.data;
        } else {
          log.warn("Failed to parse response as JSON", {
            url,
            error: parseResult.error,
          });
          throw new ExternalAPIError(
            "yahoo",
            response.status,
            `Invalid JSON response: ${parseResult.error}`
          );
        }
      } else {
        rawData = response.json;
      }

      const data = validateWithSchema<T>(rawData, schema, response.status);

      return {
        status: response.status,
        data,
        text,
      };
    });
  }

  clear(): void {
    this.cookie = null;
    this.crumb = null;
  }
}

let authInstance: YahooFinanceAuth | null = null;

export function getYahooAuth(): YahooFinanceAuth {
  if (!authInstance) {
    authInstance = new YahooFinanceAuth();
  }
  return authInstance;
}
