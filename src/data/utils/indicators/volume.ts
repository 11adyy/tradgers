/**
 * @fileoverview Volume metrics calculation.
 * Provides volume analysis including average volume and ratio calculations.
 */

import type { Bar } from "../../types";
import { round2 } from "./utils";

export interface VolumeMetricsResult {
  current: number;
  avg: number;
  ratio: number;
  is_intraday: boolean;
}

export function calculateVolumeMetricsTechnical(
  bars: Bar[],
  period: number = 20
): VolumeMetricsResult | null {
  if (bars.length < period + 1) return null;

  const latestBar = bars[bars.length - 1];
  if (!latestBar) return null;
  const latestBarDate = new Date(latestBar.t);
  const now = new Date();

  const isToday = latestBarDate.toDateString() === now.toDateString();
  const currentHourUTC = now.getUTCHours();
  const isMarketHours = currentHourUTC >= 14 && currentHourUTC < 21;
  const isIntraday = isToday && isMarketHours;

  const volumeBarIndex = isIntraday ? bars.length - 2 : bars.length - 1;
  const volumeBar = bars[volumeBarIndex];
  if (!volumeBar) return null;
  const currentVolume = volumeBar.v;

  const avgStartIndex = isIntraday
    ? bars.length - period - 1
    : bars.length - period;
  const avgEndIndex = isIntraday ? bars.length - 1 : bars.length;
  const avgSlice = bars.slice(Math.max(0, avgStartIndex), avgEndIndex);
  const avgVolume =
    avgSlice.reduce((acc, bar) => acc + bar.v, 0) / avgSlice.length;

  return {
    current: Math.round(currentVolume),
    avg: Math.round(avgVolume),
    ratio: avgVolume > 0 ? round2(currentVolume / avgVolume) : 0,
    is_intraday: isIntraday,
  };
}
