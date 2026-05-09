/**
 * @fileoverview Yahoo Finance auth types.
 * Defines types for Yahoo Finance authentication and API responses.
 */

export interface YahooResponse<T = unknown> {
  status: number;
  data: T;
  text?: string;
}

export interface CookieEntry {
  key: string;
  value: string;
}

export interface CookieMapEntry {
  value: string;
}

export interface HttpResponse {
  status: number;
  text?: string;
  json?: unknown;
  data?: unknown;
}
