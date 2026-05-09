/**
 * @fileoverview Sector performance analysis service.
 * Calculates sector performance metrics and rankings.
 * Provides sector indices data and relative performance analysis.
 */

import {
  closestPriorClose,
  percentageChange,
  findFirstBarOfYear,
  calculateVolumeMetrics,
  round2,
  LOOKBACK_1W,
  LOOKBACK_1M,
  LOOKBACK_3M,
  SLACK_1W,
  SLACK_1M,
  SLACK_3M,
} from "../../utils";
import { getStartDateStr } from "../../utils/date";
import { fetchSymbolData } from "../stock/fetch-symbol-data";
import type { SectorPerformanceResult, SectorMetric } from "../../types";

const SECTOR_CONFIG = [
  { ticker: "XLK", name: "Technology" },
  { ticker: "XLF", name: "Financials" },
  { ticker: "XLV", name: "Healthcare" },
  { ticker: "XLY", name: "Consumer Discretionary" },
  { ticker: "XLC", name: "Communication Services" },
  { ticker: "XLI", name: "Industrials" },
  { ticker: "XLP", name: "Consumer Staples" },
  { ticker: "XLE", name: "Energy" },
  { ticker: "XLU", name: "Utilities" },
  { ticker: "XLRE", name: "Real Estate" },
  { ticker: "XLB", name: "Materials" },
];

export class SectorPerformanceService {
  async getSectorPerformance(): Promise<SectorPerformanceResult> {
    const warnings: string[] = [];
    const results: SectorPerformanceResult = {
      timestamp: new Date().toISOString(),
      sectors: [],
      rotation_metrics: {
        top_3_tickers: [],
        bottom_3_tickers: [],
        performance_spread: null,
        leader_changes_1w_to_1m: 0,
      },
      warnings,
    };

    const startDateStr = getStartDateStr();
    const allSymbols = [...SECTOR_CONFIG.map(s => s.ticker), "SPY"];
    const allData = await fetchSymbolData(allSymbols, startDateStr, warnings);

    const spyData = allData.find(d => d.symbol === "SPY");
    const spyValid = spyData && spyData.bars && spyData.bars.length > 0;

    if (!spyValid) {
      warnings.push(
        "SPY data unavailable; relative strength and rotation metrics may be limited."
      );
    }

    const spyBars = spyValid ? spyData!.bars : [];
    const spyLatest = spyBars.length ? spyBars[spyBars.length - 1] : null;
    const spyAnchorTs = spyLatest
      ? new Date(spyLatest.t).getTime()
      : Date.now();

    const spyCurrentClose = spyLatest?.c ?? null;
    const spy1W = spyValid
      ? closestPriorClose(
          spyBars,
          LOOKBACK_1W,
          SLACK_1W,
          spyAnchorTs,
          "SPY 1w",
          warnings
        ).close
      : null;
    const spyReturn1W = percentageChange(
      "SPY 1w",
      spyCurrentClose,
      spy1W,
      warnings
    );

    const sectorMetrics: SectorMetric[] = [];
    const currentYear = new Date(spyAnchorTs).getFullYear();

    for (const sector of SECTOR_CONFIG) {
      const sectorData = allData.find(d => d.symbol === sector.ticker);
      const sectorWarnings: string[] = [];

      if (!sectorData) {
        sectorMetrics.push({
          ticker: sector.ticker,
          name: sector.name,
          status: "error",
          error: "Data not found",
          returns: null,
          rank: { "1w": null, "1m": null },
          relative_strength: { vs_spy: null },
          momentum: { is_accelerating: null, return_spread_1w_vs_1m: null },
          volume: null,
          avg_volume_20d: null,
        });
        continue;
      }

      if (!sectorData.bars || sectorData.bars.length === 0) {
        sectorMetrics.push({
          ticker: sector.ticker,
          name: sector.name,
          status: "error",
          error: "Missing historical data",
          returns: null,
          rank: { "1w": null, "1m": null },
          relative_strength: { vs_spy: null },
          momentum: { is_accelerating: null, return_spread_1w_vs_1m: null },
          volume: null,
          avg_volume_20d: null,
          warnings: sectorWarnings.length ? sectorWarnings : undefined,
        });
        continue;
      }

      const bars = sectorData.bars;
      const lastBar = bars[bars.length - 1];
      if (!lastBar) {
        sectorWarnings.push(`${sector.ticker} has no bars available`);
        continue;
      }
      const currentClose = lastBar.c;
      const anchorTs = new Date(lastBar.t).getTime();

      const lb1W = closestPriorClose(
        bars,
        LOOKBACK_1W,
        SLACK_1W,
        anchorTs,
        `${sector.ticker} 1w`,
        sectorWarnings
      ).close;
      const lb1M = closestPriorClose(
        bars,
        LOOKBACK_1M,
        SLACK_1M,
        anchorTs,
        `${sector.ticker} 1m`,
        sectorWarnings
      ).close;
      const lb3M = closestPriorClose(
        bars,
        LOOKBACK_3M,
        SLACK_3M,
        anchorTs,
        `${sector.ticker} 3m`,
        sectorWarnings
      ).close;
      const priceYTD = findFirstBarOfYear(bars, currentYear);

      if (priceYTD === null) {
        sectorWarnings.push(
          `${sector.ticker} YTD price unavailable; ytd return missing.`
        );
      }

      const return1W = percentageChange(
        `${sector.ticker} 1w`,
        currentClose,
        lb1W,
        sectorWarnings
      );
      const return1M = percentageChange(
        `${sector.ticker} 1m`,
        currentClose,
        lb1M,
        sectorWarnings
      );
      const return3M = percentageChange(
        `${sector.ticker} 3m`,
        currentClose,
        lb3M,
        sectorWarnings
      );
      const returnYTD = percentageChange(
        `${sector.ticker} ytd`,
        currentClose,
        priceYTD,
        sectorWarnings
      );

      const relativeStrength1W =
        spyReturn1W !== null && return1W !== null
          ? return1W - spyReturn1W
          : null;

      const isAccelerating =
        return1W !== null && return1M !== null ? return1W > return1M : null;
      const returnSpread1WVs1M =
        return1W !== null && return1M !== null ? return1W - return1M : null;

      const volumeData = calculateVolumeMetrics(bars);
      const volumeRatio =
        volumeData.volume &&
        volumeData.avg_volume_20d &&
        volumeData.avg_volume_20d > 0
          ? volumeData.volume / volumeData.avg_volume_20d
          : null;

      sectorMetrics.push({
        ticker: sector.ticker,
        name: sector.name,
        status: "ok",
        price: round2(currentClose),
        returns: {
          "1w": round2(return1W),
          "1m": round2(return1M),
          "3m": round2(return3M),
          ytd: round2(returnYTD),
        },
        rank: { "1w": 0, "1m": 0 },
        relative_strength: { vs_spy: round2(relativeStrength1W) },
        momentum: {
          is_accelerating: isAccelerating,
          return_spread_1w_vs_1m: round2(returnSpread1WVs1M),
        },
        volume: volumeData.volume,
        avg_volume_20d: volumeData.avg_volume_20d,
        volume_ratio: round2(volumeRatio),
        last_update: lastBar.t,
        warnings: sectorWarnings.length ? sectorWarnings : undefined,
      });
    }

    const sortable1W = sectorMetrics.filter(
      s => s.returns && s.returns["1w"] !== null
    );
    const sortable1M = sectorMetrics.filter(
      s => s.returns && s.returns["1m"] !== null
    );
    const sorted1W = [...sortable1W].sort(
      (a, b) => (b.returns!["1w"] as number) - (a.returns!["1w"] as number)
    );
    const sorted1M = [...sortable1M].sort(
      (a, b) => (b.returns!["1m"] as number) - (a.returns!["1m"] as number)
    );

    sectorMetrics.forEach(sector => {
      const rank1W = sorted1W.findIndex(s => s.ticker === sector.ticker);
      const rank1M = sorted1M.findIndex(s => s.ticker === sector.ticker);
      sector.rank["1w"] = rank1W === -1 ? null : rank1W + 1;
      sector.rank["1m"] = rank1M === -1 ? null : rank1M + 1;
    });

    const top3Tickers = sorted1W.slice(0, 3).map(s => s.ticker);
    const bottom3Tickers = sorted1W
      .slice(-3)
      .reverse()
      .map(s => s.ticker);

    const topSector = sorted1W[0];
    const bottomSector = sorted1W[sorted1W.length - 1];
    const topReturn = topSector?.returns?.["1w"] ?? null;
    const bottomReturn = bottomSector?.returns?.["1w"] ?? null;
    const performanceSpread =
      topReturn !== null &&
      topReturn !== undefined &&
      bottomReturn !== null &&
      bottomReturn !== undefined
        ? topReturn - bottomReturn
        : null;

    let leaderChanges = 0;
    const midpoint = Math.ceil(sectorMetrics.length / 2);
    sectorMetrics.forEach(sector => {
      const rank1W = sector.rank["1w"];
      const rank1M = sector.rank["1m"];
      if (rank1W !== null && rank1M !== null) {
        const was1MTopHalf = rank1M <= midpoint;
        const is1WTopHalf = rank1W <= midpoint;
        if (was1MTopHalf !== is1WTopHalf) {
          leaderChanges++;
        }
      }
    });

    results.sectors = sectorMetrics;
    results.rotation_metrics = {
      top_3_tickers: top3Tickers,
      bottom_3_tickers: bottom3Tickers,
      performance_spread: round2(performanceSpread),
      leader_changes_1w_to_1m: leaderChanges,
    };

    return results;
  }
}

export const sectorPerformanceService = new SectorPerformanceService();
