/**
 * @fileoverview Pivot points calculation utilities.
 * Calculates support and resistance levels using pivot point analysis.
 * Provides classic pivot levels including R1, R2, S1, S2.
 */

import type { Bar } from "../types";
import { round2 } from "./indicators";

export interface PivotPointsResult {
  pivot: number;
  r1: number;
  r2: number;
  r3: number;
  s1: number;
  s2: number;
  s3: number;
}

export function calculatePivotPoints(bar: Bar): PivotPointsResult {
  const { h: high, l: low, c: close } = bar;

  const pivot = (high + low + close) / 3;
  const range = high - low;

  const r1 = 2 * pivot - low;
  const s1 = 2 * pivot - high;

  const r2 = pivot + range;
  const s2 = pivot - range;

  const r3 = high + 2 * (pivot - low);
  const s3 = low - 2 * (high - pivot);

  return {
    pivot: round2(pivot),
    r1: round2(r1),
    r2: round2(r2),
    r3: round2(r3),
    s1: round2(s1),
    s2: round2(s2),
    s3: round2(s3),
  };
}
