/**
 * @fileoverview Application configuration.
 * Manages environment variable loading and validation using Zod schemas.
 * Provides typed access to configuration values throughout the application.
 */

import { z } from "zod";
import { ConfigurationError } from "./errors";

declare const process: { env: Record<string, string | undefined> } | undefined;

const EnvSchema = z.object({
  ALPACA_API_KEY: z.string().min(1, "ALPACA_API_KEY is required"),
  ALPACA_SECRET_KEY: z.string().min(1, "ALPACA_SECRET_KEY is required"),
  FRED_API_KEY: z.string().min(1, "FRED_API_KEY is required"),
  TAVILY_API_KEY: z.string().min(1, "TAVILY_API_KEY is required"),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
});

export type Config = z.infer<typeof EnvSchema>;

let cachedConfig: Config | null = null;

export function getConfig(): Config {
  if (cachedConfig) {
    return cachedConfig;
  }

  const env = typeof process !== "undefined" ? process.env : {};
  const result = EnvSchema.safeParse(env);

  if (!result.success) {
    const formatted = result.error.issues
      .map(issue => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");

    throw new ConfigurationError(
      `Configuration validation failed:\n${formatted}`
    );
  }

  cachedConfig = result.data;
  return cachedConfig;
}

export const ALPACA_DATA_URL = "https://data.alpaca.markets";
export const ALPACA_OPTIONS_DATA_URL = "https://data.alpaca.markets";
export const ALPACA_TRADING_API_URL = "https://paper-api.alpaca.markets";
export const FRED_BASE_URL = "https://api.stlouisfed.org/fred";

export function getAlpacaHeaders(): Record<string, string> {
  const config = getConfig();
  return {
    "APCA-API-KEY-ID": config.ALPACA_API_KEY,
    "APCA-API-SECRET-KEY": config.ALPACA_SECRET_KEY,
    "Content-Type": "application/json",
  };
}
