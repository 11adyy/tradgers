/**
 * @fileoverview Swing point detection utilities.
 * Identifies swing highs and swing lows in price data.
 * Provides touch counting and strength classification for key levels.
 */

import type { Bar } from "../types";
import type { LevelStrength } from "../types/support-resistance";
import { round2 } from "./indicators";

export interface SwingPoint {
  price: number;
  date: string;
  index: number;
}

export function detectSwingHighs(
  bars: Bar[],
  windowSize: number = 5
): SwingPoint[] {
  const swingHighs: SwingPoint[] = [];

  if (bars.length < windowSize + 1) {
    return swingHighs;
  }

  for (let i = windowSize; i < bars.length - windowSize; i++) {
    const currentBar = bars[i];
    if (!currentBar) continue;
    const currentHigh = currentBar.h;
    let isSwingHigh = true;

    for (let j = i - windowSize; j < i; j++) {
      const bar = bars[j];
      if (!bar) continue;
      if (bar.h > currentHigh) {
        isSwingHigh = false;
        break;
      }
    }

    if (isSwingHigh) {
      for (let j = i + 1; j <= i + windowSize; j++) {
        const bar = bars[j];
        if (!bar) continue;
        if (bar.h > currentHigh) {
          isSwingHigh = false;
          break;
        }
      }
    }

    if (isSwingHigh) {
      swingHighs.push({
        price: round2(currentHigh),
        date: currentBar.t.split("T")[0] ?? "",
        index: i,
      });
    }
  }

  for (let i = bars.length - windowSize; i < bars.length; i++) {
    const currentBar = bars[i];
    if (!currentBar) continue;
    const currentHigh = currentBar.h;
    const barsAfter = bars.length - i - 1;

    if (i < windowSize) continue;

    let isSwingHigh = true;
    for (let j = i - windowSize; j < i; j++) {
      const bar = bars[j];
      if (!bar) continue;
      if (bar.h > currentHigh) {
        isSwingHigh = false;
        break;
      }
    }
    if (isSwingHigh && barsAfter > 0) {
      for (let j = i + 1; j < bars.length; j++) {
        const bar = bars[j];
        if (!bar) continue;
        if (bar.h > currentHigh) {
          isSwingHigh = false;
          break;
        }
      }
    }

    if (isSwingHigh) {
      swingHighs.push({
        price: round2(currentHigh),
        date: currentBar.t.split("T")[0] ?? "",
        index: i,
      });
    }
  }

  return swingHighs;
}

export function detectSwingLows(
  bars: Bar[],
  windowSize: number = 5
): SwingPoint[] {
  const swingLows: SwingPoint[] = [];

  if (bars.length < windowSize + 1) {
    return swingLows;
  }

  for (let i = windowSize; i < bars.length - windowSize; i++) {
    const currentBar = bars[i];
    if (!currentBar) continue;
    const currentLow = currentBar.l;
    let isSwingLow = true;

    for (let j = i - windowSize; j < i; j++) {
      const bar = bars[j];
      if (!bar) continue;
      if (bar.l < currentLow) {
        isSwingLow = false;
        break;
      }
    }

    if (isSwingLow) {
      for (let j = i + 1; j <= i + windowSize; j++) {
        const bar = bars[j];
        if (!bar) continue;
        if (bar.l < currentLow) {
          isSwingLow = false;
          break;
        }
      }
    }

    if (isSwingLow) {
      swingLows.push({
        price: round2(currentLow),
        date: currentBar.t.split("T")[0] ?? "",
        index: i,
      });
    }
  }

  for (let i = bars.length - windowSize; i < bars.length; i++) {
    const currentBar = bars[i];
    if (!currentBar) continue;
    const currentLow = currentBar.l;
    const barsAfter = bars.length - i - 1;

    if (i < windowSize) continue;

    let isSwingLow = true;
    for (let j = i - windowSize; j < i; j++) {
      const bar = bars[j];
      if (!bar) continue;
      if (bar.l < currentLow) {
        isSwingLow = false;
        break;
      }
    }
    if (isSwingLow && barsAfter > 0) {
      for (let j = i + 1; j < bars.length; j++) {
        const bar = bars[j];
        if (!bar) continue;
        if (bar.l < currentLow) {
          isSwingLow = false;
          break;
        }
      }
    }

    if (isSwingLow) {
      swingLows.push({
        price: round2(currentLow),
        date: currentBar.t.split("T")[0] ?? "",
        index: i,
      });
    }
  }

  return swingLows;
}

export function countTouches(
  bars: Bar[],
  priceLevel: number,
  tolerancePct: number = 1.0,
  isResistance: boolean = true,
  minDaysBetweenTouches: number = 5
): number {
  const tolerance = priceLevel * (tolerancePct / 100);
  const lowerBound = priceLevel - tolerance;
  const upperBound = priceLevel + tolerance;

  const touchIndices: number[] = [];

  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i];
    if (!bar) continue;
    if (isResistance) {
      if (bar.h >= lowerBound && bar.h <= upperBound) {
        touchIndices.push(i);
      }
    } else {
      if (bar.l >= lowerBound && bar.l <= upperBound) {
        touchIndices.push(i);
      }
    }
  }

  if (touchIndices.length === 0) return 0;

  let distinctTouches = 1;
  const firstIndex = touchIndices[0];
  if (firstIndex === undefined) return 0;
  let lastCountedIndex = firstIndex;

  for (let i = 1; i < touchIndices.length; i++) {
    const currentIndex = touchIndices[i];
    if (currentIndex === undefined) continue;
    const daysBetween = currentIndex - lastCountedIndex;

    if (daysBetween >= minDaysBetweenTouches) {
      distinctTouches++;
      lastCountedIndex = currentIndex;
    }
  }

  return distinctTouches;
}

export function findLastTested(
  bars: Bar[],
  priceLevel: number,
  tolerancePct: number = 1.0,
  isResistance: boolean = true
): string {
  const tolerance = priceLevel * (tolerancePct / 100);
  const lowerBound = priceLevel - tolerance;
  const upperBound = priceLevel + tolerance;

  for (let i = bars.length - 1; i >= 0; i--) {
    const bar = bars[i];
    if (!bar) continue;
    if (isResistance) {
      if (bar.h >= lowerBound && bar.h <= upperBound) {
        return bar.t.split("T")[0] ?? "";
      }
    } else {
      if (bar.l >= lowerBound && bar.l <= upperBound) {
        return bar.t.split("T")[0] ?? "";
      }
    }
  }

  const lastBar = bars[bars.length - 1];
  if (lastBar) {
    return lastBar.t.split("T")[0] ?? "";
  }
  return new Date().toISOString().split("T")[0] ?? "";
}

export function classifyStrength(touches: number): LevelStrength {
  if (touches >= 3) {
    return "strong";
  } else if (touches >= 2) {
    return "moderate";
  } else {
    return "weak";
  }
}

export function consolidateSwingPoints(
  points: SwingPoint[],
  tolerancePct: number = 1.5
): SwingPoint[] {
  if (points.length === 0) return [];

  const sorted = [...points].sort((a, b) => a.price - b.price);
  const consolidated: SwingPoint[] = [];

  const firstPoint = sorted[0];
  if (!firstPoint) return [];

  let currentGroup: SwingPoint[] = [firstPoint];

  for (let i = 1; i < sorted.length; i++) {
    const current = sorted[i];
    if (!current) continue;
    const groupFirst = currentGroup[0];
    if (!groupFirst) continue;
    const groupBase = groupFirst.price;
    const tolerance = groupBase * (tolerancePct / 100);

    if (Math.abs(current.price - groupBase) <= tolerance) {
      currentGroup.push(current);
    } else {
      const avgPrice = round2(
        currentGroup.reduce((sum, p) => sum + p.price, 0) / currentGroup.length
      );
      const mostRecent = currentGroup.reduce<SwingPoint>(
        (latest, p) => (new Date(p.date) > new Date(latest.date) ? p : latest),
        currentGroup[0]!
      );
      consolidated.push({
        price: avgPrice,
        date: mostRecent.date,
        index: mostRecent.index,
      });
      currentGroup = [current];
    }
  }

  if (currentGroup.length > 0) {
    const avgPrice = round2(
      currentGroup.reduce((sum, p) => sum + p.price, 0) / currentGroup.length
    );
    const groupFirst = currentGroup[0];
    if (groupFirst) {
      const mostRecent = currentGroup.reduce<SwingPoint>(
        (latest, p) => (new Date(p.date) > new Date(latest.date) ? p : latest),
        groupFirst
      );
      consolidated.push({
        price: avgPrice,
        date: mostRecent.date,
        index: mostRecent.index,
      });
    }
  }

  return consolidated;
}
