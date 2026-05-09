/**
 * @fileoverview Domain error definitions.
 * Defines custom error classes for application-specific error handling.
 * Includes domain errors, API errors, and operational errors.
 */

export abstract class DomainError extends Error {
  abstract readonly code: string;

  abstract readonly isOperational: boolean;

  readonly statusCode: number;

  constructor(
    message: string,
    statusCode: number = 500,
    public readonly cause?: Error
  ) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }

  toJSON(): Record<string, unknown> {
    return {
      code: this.code,
      message: this.message,
      name: this.name,
      statusCode: this.statusCode,
    };
  }
}

export class ConfigurationError extends DomainError {
  readonly code = "CONFIGURATION_ERROR";
  readonly isOperational = false;

  constructor(message: string, cause?: Error) {
    super(message, 500, cause);
  }
}

/**
 * General API error for non-external API failures.
 * Used for internal API errors or when provider is not one of the external providers.
 * For external APIs (Alpaca, Yahoo), use ExternalAPIError instead.
 */
export class APIError extends DomainError {
  readonly code = "API_ERROR";
  readonly isOperational = true;

  constructor(
    message: string,
    public readonly service: string,
    statusCode: number = 500,
    cause?: Error
  ) {
    super(message, statusCode, cause);
  }

  toJSON(): Record<string, unknown> {
    return {
      ...super.toJSON(),
      service: this.service,
    };
  }
}

export type ExternalProvider = "alpaca" | "yahoo" | "fred" | "tavily";

export class ExternalAPIError extends DomainError {
  readonly code = "EXTERNAL_API_ERROR";
  readonly isOperational = true;

  constructor(
    public readonly provider: ExternalProvider,
    public readonly providerStatusCode: number,
    message: string,
    cause?: Error
  ) {
    super(
      `${provider} API error (${providerStatusCode}): ${message}`,
      502,
      cause
    );
  }

  toJSON(): Record<string, unknown> {
    return {
      ...super.toJSON(),
      provider: this.provider,
      providerStatusCode: this.providerStatusCode,
    };
  }
}

export class ExternalAPITimeoutError extends DomainError {
  readonly code = "EXTERNAL_API_TIMEOUT";
  readonly isOperational = true;

  constructor(
    public readonly provider: ExternalProvider,
    public readonly timeoutMs: number
  ) {
    super(`${provider} API request timed out after ${timeoutMs}ms`, 504);
  }
}

export class ExternalAPIRateLimitError extends DomainError {
  readonly code = "EXTERNAL_API_RATE_LIMIT";
  readonly isOperational = true;

  constructor(
    public readonly provider: ExternalProvider,
    public readonly retryAfterMs?: number
  ) {
    const retryMsg = retryAfterMs ? ` Retry after ${retryAfterMs}ms.` : "";
    super(`${provider} API rate limit exceeded.${retryMsg}`, 429);
  }
}

export class InvalidOrderError extends DomainError {
  readonly code = "INVALID_ORDER";
  readonly isOperational = true;

  constructor(
    message: string,
    public readonly orderDetails?: Record<string, unknown>
  ) {
    super(message, 400);
  }

  toJSON(): Record<string, unknown> {
    return {
      ...super.toJSON(),
      orderDetails: this.orderDetails,
    };
  }
}

export class ValidationError extends DomainError {
  readonly code = "VALIDATION_ERROR";
  readonly isOperational = true;

  constructor(
    message: string,
    public readonly field?: string
  ) {
    super(message, 400);
  }

  toJSON(): Record<string, unknown> {
    return {
      ...super.toJSON(),
      field: this.field,
    };
  }
}

export class NotFoundError extends DomainError {
  readonly code = "NOT_FOUND";
  readonly isOperational = true;

  constructor(
    message: string,
    public readonly resource?: string
  ) {
    super(message, 404);
  }

  toJSON(): Record<string, unknown> {
    return {
      ...super.toJSON(),
      resource: this.resource,
    };
  }
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === "string") {
    return error;
  }
  return "Unknown error";
}

export function isOperationalError(error: unknown): boolean {
  return error instanceof DomainError && error.isOperational;
}
