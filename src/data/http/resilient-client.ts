/**
 * @fileoverview Resilient HTTP client.
 * Provides HTTP client with retry logic, circuit breaker, and timeout handling.
 * Wraps external API calls with resilience patterns for production reliability.
 */

import type { ZodSchema } from "zod";
import {
  ExternalAPIError,
  ExternalAPIRateLimitError,
  ExternalAPITimeoutError,
  type ExternalProvider,
} from "../errors";

export interface RetryConfig {
  maxRetries: number;
  baseDelayMs: number;
  maxDelayMs: number;
  retryableStatuses: number[];
}

export interface CircuitBreakerConfig {
  failureThreshold: number;
  resetTimeoutMs: number;
}

export interface ResilientClientConfig {
  provider: ExternalProvider;
  retry?: Partial<RetryConfig>;
  circuitBreaker?: Partial<CircuitBreakerConfig>;
  timeoutMs?: number;
}

const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 1,
  baseDelayMs: 200,
  maxDelayMs: 1000,
  retryableStatuses: [408, 429, 500, 502, 503, 504],
};

const DEFAULT_CIRCUIT_BREAKER_CONFIG: CircuitBreakerConfig = {
  failureThreshold: 5,
  resetTimeoutMs: 30000,
};

type CircuitState = "closed" | "open" | "half-open";

interface SharedCircuitState {
  state: CircuitState;
  failureCount: number;
  lastFailureTime: number;
  config: CircuitBreakerConfig;
}

const circuitBreakerRegistry = new Map<ExternalProvider, SharedCircuitState>();

function getOrCreateCircuitState(
  provider: ExternalProvider,
  config: CircuitBreakerConfig
): SharedCircuitState {
  let state = circuitBreakerRegistry.get(provider);
  if (!state) {
    state = {
      state: "closed",
      failureCount: 0,
      lastFailureTime: 0,
      config,
    };
    circuitBreakerRegistry.set(provider, state);
  }
  return state;
}

export class ResilientHttpClient {
  private readonly provider: ExternalProvider;
  private readonly retryConfig: RetryConfig;
  private readonly timeoutMs: number;
  private readonly circuitState: SharedCircuitState;

  constructor(config: ResilientClientConfig) {
    this.provider = config.provider;
    this.retryConfig = { ...DEFAULT_RETRY_CONFIG, ...config.retry };
    const circuitConfig = {
      ...DEFAULT_CIRCUIT_BREAKER_CONFIG,
      ...config.circuitBreaker,
    };
    this.timeoutMs = config.timeoutMs ?? 5000;
    this.circuitState = getOrCreateCircuitState(this.provider, circuitConfig);
  }

  async fetch<T>(
    url: string,
    options: RequestInit = {},
    schema?: ZodSchema<T>
  ): Promise<T> {
    this.checkCircuitBreaker();

    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= this.retryConfig.maxRetries; attempt++) {
      try {
        const response = await this.fetchWithTimeout(url, options);

        if (!response.ok) {
          if (response.status === 429) {
            const retryAfter = response.headers.get("Retry-After");

            const retryMs = Math.min(
              retryAfter
                ? parseInt(retryAfter, 10) * 1000
                : this.calculateDelay(attempt),
              this.retryConfig.maxDelayMs
            );

            lastError = new ExternalAPIRateLimitError(this.provider, retryMs);

            if (attempt < this.retryConfig.maxRetries) {
              await this.delay(retryMs);
              continue;
            }

            this.onFailure();
            throw lastError;
          }

          if (this.retryConfig.retryableStatuses.includes(response.status)) {
            const errorText = await response.text();
            lastError = new ExternalAPIError(
              this.provider,
              response.status,
              errorText
            );

            if (attempt < this.retryConfig.maxRetries) {
              await this.delay(this.calculateDelay(attempt));
              continue;
            }
          }

          const errorText = await response.text();
          this.onFailure();
          throw new ExternalAPIError(this.provider, response.status, errorText);
        }

        this.onSuccess();
        const rawData: unknown = await response.json();

        if (schema) {
          const result = schema.safeParse(rawData);
          if (!result.success) {
            throw new ExternalAPIError(
              this.provider,
              response.status,
              `Response validation failed: ${result.error.issues.map(i => i.message).join(", ")}`
            );
          }
          return result.data;
        }

        return rawData as T;
      } catch (error) {
        if (error instanceof ExternalAPIRateLimitError) {
          throw error;
        }

        if (error instanceof ExternalAPITimeoutError) {
          lastError = error;
          if (attempt < this.retryConfig.maxRetries) {
            await this.delay(this.calculateDelay(attempt));
            continue;
          }
          this.onFailure();
          throw error;
        }

        if (error instanceof ExternalAPIError) {
          lastError = error;
          throw error;
        }

        lastError = error instanceof Error ? error : new Error(String(error));
        if (attempt < this.retryConfig.maxRetries) {
          await this.delay(this.calculateDelay(attempt));
          continue;
        }

        this.onFailure();
        throw new ExternalAPIError(
          this.provider,
          0,
          lastError.message,
          lastError
        );
      }
    }

    this.onFailure();
    throw (
      lastError ||
      new ExternalAPIError(this.provider, 0, "Unknown error after retries")
    );
  }

  private async fetchWithTimeout(
    url: string,
    options: RequestInit
  ): Promise<Response> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      });
      return response;
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new ExternalAPITimeoutError(this.provider, this.timeoutMs);
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private calculateDelay(attempt: number): number {
    const exponentialDelay =
      this.retryConfig.baseDelayMs * Math.pow(2, attempt);
    const jitter = Math.random() * 0.3 * exponentialDelay;
    return Math.min(exponentialDelay + jitter, this.retryConfig.maxDelayMs);
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private checkCircuitBreaker(): void {
    if (this.circuitState.state === "closed") {
      return;
    }

    if (this.circuitState.state === "open") {
      const timeSinceLastFailure =
        Date.now() - this.circuitState.lastFailureTime;

      if (timeSinceLastFailure >= this.circuitState.config.resetTimeoutMs) {
        this.circuitState.state = "half-open";
        return;
      }

      throw new ExternalAPIError(
        this.provider,
        503,
        `Circuit breaker is open. Too many failures in ${this.provider} API calls.`
      );
    }
  }

  private onSuccess(): void {
    this.circuitState.failureCount = 0;
    this.circuitState.state = "closed";
  }

  private onFailure(): void {
    this.circuitState.failureCount++;
    this.circuitState.lastFailureTime = Date.now();

    if (
      this.circuitState.failureCount >=
      this.circuitState.config.failureThreshold
    ) {
      this.circuitState.state = "open";
    }
  }
}

export const alpacaClient = new ResilientHttpClient({
  provider: "alpaca",
  retry: { maxRetries: 1 },
  timeoutMs: 15000,
});

export const alpacaOptionsClient = new ResilientHttpClient({
  provider: "alpaca",
  retry: { maxRetries: 2 },
  timeoutMs: 10000,
});

export const fredHttpClient = new ResilientHttpClient({
  provider: "fred",
  retry: { maxRetries: 2 },
  timeoutMs: 10000,
});

export const tavilyHttpClient = new ResilientHttpClient({
  provider: "tavily",
  retry: { maxRetries: 2 },
  timeoutMs: 30000,
});
