/**
 * @fileoverview Yahoo Finance auth utilities.
 * Provides JSON parsing and schema validation utilities.
 */

import type { ZodSchema } from "zod";
import { ExternalAPIError } from "../errors";

export function safeJsonParse(
  text: string
): { success: true; data: unknown } | { success: false; error: string } {
  try {
    return { success: true, data: JSON.parse(text) };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "JSON parse failed",
    };
  }
}

export function validateWithSchema<T>(
  rawData: unknown,
  schema: ZodSchema<T> | undefined,
  status: number
): T {
  if (!schema) {
    return rawData as T;
  }

  const result = schema.safeParse(rawData);
  if (!result.success) {
    throw new ExternalAPIError(
      "yahoo",
      status,
      `Response validation failed: ${result.error.issues.map(i => i.message).join(", ")}`
    );
  }
  return result.data;
}
