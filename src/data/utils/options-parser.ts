/**
 * @fileoverview Options symbol parsing utilities.
 * Parses option symbols in OCC format (ticker + date + type + strike).
 * Provides symbol validation and component extraction.
 */

import type { ParsedOptionSymbol } from "../types/options";

export function parseOptionSymbol(symbol: string): ParsedOptionSymbol | null {
  const regex = /^([A-Z]+)(\d{6})([CP])(\d{8})$/;
  const match = symbol.match(regex);

  if (!match) {
    return null;
  }

  const underlying = match[1];
  const dateStr = match[2];
  const typeChar = match[3];
  const strikeStr = match[4];

  if (!underlying || !dateStr || !typeChar || !strikeStr) {
    return null;
  }

  const year = 2000 + parseInt(dateStr.slice(0, 2), 10);
  const month = dateStr.slice(2, 4);
  const day = dateStr.slice(4, 6);
  const expiration = `${year}-${month}-${day}`;

  const type: "call" | "put" = typeChar === "C" ? "call" : "put";

  const strike = parseInt(strikeStr, 10) / 1000;

  return {
    underlying,
    expiration,
    type,
    strike,
  };
}

export function calculateMid(bid: number, ask: number): number {
  if (bid <= 0 && ask <= 0) return 0;
  if (bid <= 0) return ask;
  if (ask <= 0) return bid;
  return (bid + ask) / 2;
}

export function calculateSpreadPct(
  bid: number,
  ask: number,
  mid: number
): number {
  if (mid <= 0) return 0;
  return ((ask - bid) / mid) * 100;
}
