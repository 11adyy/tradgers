/**
 * @fileoverview Volume cluster analysis utilities.
 * Identifies significant price levels with high trading volume.
 * Provides support/resistance identification based on volume profiles.
 */

import type { Bar } from "../types";
import { round2 } from "./indicators";

export interface VolumeCluster {
  priceLevel: number;
  totalVolume: number;
  barCount: number;
  avgPrice: number;
}

export function findVolumeClusters(
  bars: Bar[],
  bucketPct: number = 1.0,
  minBarsInCluster: number = 3
): VolumeCluster[] {
  if (bars.length === 0) return [];

  let minPrice = Infinity;
  let maxPrice = -Infinity;
  let totalVolume = 0;

  for (const bar of bars) {
    const avgBarPrice = (bar.h + bar.l) / 2;
    if (avgBarPrice < minPrice) minPrice = avgBarPrice;
    if (avgBarPrice > maxPrice) maxPrice = avgBarPrice;
    totalVolume += bar.v;
  }

  if (minPrice === maxPrice || totalVolume === 0) return [];

  const priceRange = maxPrice - minPrice;
  const bucketSize = priceRange * (bucketPct / 100);

  if (bucketSize <= 0) return [];

  const buckets = new Map<
    number,
    { volume: number; count: number; priceSum: number }
  >();

  for (const bar of bars) {
    if (bar.v <= 0) continue;

    const avgBarPrice = (bar.h + bar.l) / 2;
    const bucketKey = Math.floor(avgBarPrice / bucketSize);

    const existing = buckets.get(bucketKey) || {
      volume: 0,
      count: 0,
      priceSum: 0,
    };
    existing.volume += bar.v;
    existing.count += 1;
    existing.priceSum += avgBarPrice;
    buckets.set(bucketKey, existing);
  }

  if (buckets.size === 0) return [];

  const avgVolumePerBucket = totalVolume / buckets.size;
  const clusters: VolumeCluster[] = [];

  const bucketEntries = Array.from(buckets.entries());
  for (const [bucketKey, data] of bucketEntries) {
    if (data.volume > avgVolumePerBucket && data.count >= minBarsInCluster) {
      clusters.push({
        priceLevel: round2(bucketKey * bucketSize + bucketSize / 2),
        totalVolume: data.volume,
        barCount: data.count,
        avgPrice: round2(data.priceSum / data.count),
      });
    }
  }

  clusters.sort((a, b) => b.totalVolume - a.totalVolume);

  return clusters;
}

export function isNearVolumeCluster(
  priceLevel: number,
  clusters: VolumeCluster[],
  tolerancePct: number = 1.0
): boolean {
  const tolerance = priceLevel * (tolerancePct / 100);

  return clusters.some(
    cluster => Math.abs(cluster.avgPrice - priceLevel) <= tolerance
  );
}
