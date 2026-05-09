/**
 * @fileoverview Type guards utilities.
 * Provides type guard functions for narrowing discriminated unions.
 * Used for batch results and other union types.
 */

import type {
  BatchResult,
  BatchResultSuccess,
  BatchResultError,
} from "./batch-processor";

export function isBatchResultError<T>(
  result: BatchResult<T>
): result is BatchResultError {
  return result.success === false;
}

export function isBatchResultSuccess<T>(
  result: BatchResult<T>
): result is BatchResultSuccess<T> {
  return result.success === true;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function hasProperty<K extends string>(
  obj: unknown,
  key: K
): obj is Record<K, unknown> {
  return isRecord(obj) && key in obj;
}

export function isNonNullObject(value: unknown): value is object {
  return typeof value === "object" && value !== null;
}
