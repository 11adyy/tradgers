/**
 * @fileoverview Interest rates data service.
 * Fetches interest rate data from FRED (Federal Reserve).
 * Provides current rates and historical context for Treasury yields.
 */

import { fredClient } from "../../clients";
import { formatDateISO } from "../../utils/date";
import { round2, DAY_MS, LOOKBACK_1W, LOOKBACK_1M } from "../../utils/price";
import type {
  InterestRatesResult,
  TreasuryYield,
  YieldCurve,
  FedPolicy,
} from "../../types";

export class InterestRatesService {
  private findClosestObservation(
    observations: Array<{ date: string; value: number }>,
    daysAgo: number
  ): number | null {
    if (observations.length === 0) return null;

    const targetTime = Date.now() - daysAgo * DAY_MS;

    let left = 0;
    let right = observations.length - 1;

    while (left < right) {
      const mid = Math.floor((left + right) / 2);
      const midObs = observations[mid];
      if (!midObs) break;
      const midTime = new Date(midObs.date).getTime();

      if (midTime > targetTime) {
        left = mid + 1;
      } else {
        right = mid;
      }
    }

    let closest = observations[left];
    if (!closest) return null;
    let minDiff = Math.abs(new Date(closest.date).getTime() - targetTime);

    if (left > 0) {
      const prevObs = observations[left - 1];
      if (prevObs) {
        const prevDiff = Math.abs(
          new Date(prevObs.date).getTime() - targetTime
        );
        if (prevDiff < minDiff) {
          closest = prevObs;
        }
      }
    }

    return closest.value;
  }

  private processTreasuryYield(
    data: Array<{ date: string; value: number }>
  ): TreasuryYield {
    if (!data || data.length === 0) {
      return {
        yield: null,
        change_1w: null,
        change_1m: null,
        change_1w_bps: null,
        change_1m_bps: null,
        latest_date: null,
      };
    }

    const latest = data[0];
    if (!latest) {
      return {
        yield: null,
        change_1w: null,
        change_1m: null,
        change_1w_bps: null,
        change_1m_bps: null,
        latest_date: null,
      };
    }
    const currentYield = latest.value;

    const yield1WkAgo = this.findClosestObservation(data, LOOKBACK_1W);
    const yield1MoAgo = this.findClosestObservation(data, LOOKBACK_1M);

    const change1w = yield1WkAgo !== null ? currentYield - yield1WkAgo : null;
    const change1m = yield1MoAgo !== null ? currentYield - yield1MoAgo : null;

    return {
      yield: round2(currentYield),
      change_1w: change1w !== null ? round2(change1w) : null,
      change_1m: change1m !== null ? round2(change1m) : null,
      change_1w_bps: change1w !== null ? Math.round(change1w * 100) : null,
      change_1m_bps: change1m !== null ? Math.round(change1m * 100) : null,
      latest_date: latest.date,
    };
  }

  private calculateYieldCurve(
    treasury2YData: Array<{ date: string; value: number }>,
    treasury10YData: Array<{ date: string; value: number }>,
    treasury2Y: TreasuryYield,
    treasury10Y: TreasuryYield
  ): YieldCurve {
    const yieldCurve: YieldCurve = {
      "2s10s_spread": null,
      "2s10s_spread_bps": null,
      spread_change_1w: null,
      spread_change_1w_bps: null,
      spread_change_1m: null,
      spread_change_1m_bps: null,
      is_inverted: false,
      inversion_depth: null,
    };

    if (treasury2Y.yield !== null && treasury10Y.yield !== null) {
      const currentSpread = treasury10Y.yield - treasury2Y.yield;
      yieldCurve["2s10s_spread"] = round2(currentSpread);
      yieldCurve["2s10s_spread_bps"] = Math.round(currentSpread * 100);

      yieldCurve.is_inverted = currentSpread < 0;
      if (currentSpread < 0) {
        yieldCurve.inversion_depth = Math.round(currentSpread * 100);
      }

      const yield2Y1WkAgo = this.findClosestObservation(
        treasury2YData,
        LOOKBACK_1W
      );
      const yield10Y1WkAgo = this.findClosestObservation(
        treasury10YData,
        LOOKBACK_1W
      );
      const yield2Y1MoAgo = this.findClosestObservation(
        treasury2YData,
        LOOKBACK_1M
      );
      const yield10Y1MoAgo = this.findClosestObservation(
        treasury10YData,
        LOOKBACK_1M
      );

      if (yield2Y1WkAgo !== null && yield10Y1WkAgo !== null) {
        const spread1WkAgo = yield10Y1WkAgo - yield2Y1WkAgo;
        const spreadChange1w = currentSpread - spread1WkAgo;
        yieldCurve.spread_change_1w = round2(spreadChange1w);
        yieldCurve.spread_change_1w_bps = Math.round(spreadChange1w * 100);
      }

      if (yield2Y1MoAgo !== null && yield10Y1MoAgo !== null) {
        const spread1MoAgo = yield10Y1MoAgo - yield2Y1MoAgo;
        const spreadChange1m = currentSpread - spread1MoAgo;
        yieldCurve.spread_change_1m = round2(spreadChange1m);
        yieldCurve.spread_change_1m_bps = Math.round(spreadChange1m * 100);
      }
    }

    return yieldCurve;
  }

  private calculateFedPolicy(
    fedFundsData: Array<{ date: string; value: number }>
  ): FedPolicy {
    const fedPolicy: FedPolicy = {
      fed_funds_rate: null,
      last_change_date: null,
      last_change_amount: null,
      last_change_bps: null,
      change_direction: "unchanged",
      cycle_total_change: null,
      latest_date: null,
    };

    if (!fedFundsData || fedFundsData.length === 0) {
      return fedPolicy;
    }

    const latest = fedFundsData[0];
    if (!latest) {
      return fedPolicy;
    }
    const currentRate = latest.value;
    fedPolicy.fed_funds_rate = round2(currentRate);
    fedPolicy.latest_date = latest.date;

    let lastChangeIndex = -1;
    for (let i = 1; i < fedFundsData.length; i++) {
      const currEntry = fedFundsData[i - 1];
      const prevEntry = fedFundsData[i];
      if (!currEntry || !prevEntry) continue;
      const currentRateAtI = currEntry.value;
      const previousRateAtI = prevEntry.value;

      if (Math.abs(currentRateAtI - previousRateAtI) > 0.01) {
        lastChangeIndex = i - 1;
        const changeAmount = currentRateAtI - previousRateAtI;

        fedPolicy.last_change_date = currEntry.date;
        fedPolicy.last_change_amount = round2(changeAmount);
        fedPolicy.last_change_bps = Math.round(changeAmount * 100);

        if (changeAmount > 0) {
          fedPolicy.change_direction = "hike";
        } else if (changeAmount < 0) {
          fedPolicy.change_direction = "cut";
        }
        break;
      }
    }

    if (lastChangeIndex >= 0 && fedPolicy.last_change_amount !== null) {
      const currentDirection = fedPolicy.change_direction;
      let cycleStartRate = currentRate;

      for (let i = lastChangeIndex + 1; i < fedFundsData.length; i++) {
        const currEntry = fedFundsData[i - 1];
        const prevEntry = fedFundsData[i];
        if (!currEntry || !prevEntry) continue;
        const currentRateAtI = currEntry.value;
        const previousRateAtI = prevEntry.value;
        const changeAmount = currentRateAtI - previousRateAtI;

        if (Math.abs(changeAmount) > 0.01) {
          const direction = changeAmount > 0 ? "hike" : "cut";

          if (direction !== currentDirection) {
            cycleStartRate = currentRateAtI;
            break;
          }
        }

        if (i === fedFundsData.length - 1) {
          cycleStartRate = prevEntry.value;
        }
      }

      fedPolicy.cycle_total_change = round2(currentRate - cycleStartRate);
    }

    return fedPolicy;
  }

  private generateWarnings(
    _treasury2Y: TreasuryYield,
    _treasury10Y: TreasuryYield,
    _treasury30Y: TreasuryYield,
    yieldCurve: YieldCurve
  ): string[] {
    const warnings: string[] = [];

    if (yieldCurve.is_inverted) {
      warnings.push(
        `Yield curve is inverted (2Y-10Y spread: ${yieldCurve["2s10s_spread_bps"]} bps)`
      );
    }

    if (
      yieldCurve.spread_change_1w_bps !== null &&
      Math.abs(yieldCurve.spread_change_1w_bps) > 20
    ) {
      warnings.push(
        `Large 1-week curve movement: ${yieldCurve.spread_change_1w_bps > 0 ? "+" : ""}${yieldCurve.spread_change_1w_bps} bps`
      );
    }

    return warnings;
  }

  async getInterestRates(): Promise<InterestRatesResult> {
    const today = new Date();
    const oneMonthAgo = new Date(today);
    oneMonthAgo.setDate(oneMonthAgo.getDate() - 35);

    const oneYearAgo = new Date(today);
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

    const [
      treasury3MData,
      treasury6MData,
      treasury2YData,
      treasury5YData,
      treasury10YData,
      treasury30YData,
      fedFundsData,
    ] = await Promise.all([
      fredClient
        .getObservationsInRange(
          "DGS3MO",
          formatDateISO(oneMonthAgo),
          formatDateISO(today)
        )
        .catch(() => []),
      fredClient
        .getObservationsInRange(
          "DGS6MO",
          formatDateISO(oneMonthAgo),
          formatDateISO(today)
        )
        .catch(() => []),
      fredClient.getObservationsInRange(
        "DGS2",
        formatDateISO(oneMonthAgo),
        formatDateISO(today)
      ),
      fredClient
        .getObservationsInRange(
          "DGS5",
          formatDateISO(oneMonthAgo),
          formatDateISO(today)
        )
        .catch(() => []),
      fredClient.getObservationsInRange(
        "DGS10",
        formatDateISO(oneMonthAgo),
        formatDateISO(today)
      ),
      fredClient.getObservationsInRange(
        "DGS30",
        formatDateISO(oneMonthAgo),
        formatDateISO(today)
      ),
      fredClient.getObservationsInRange(
        "FEDFUNDS",
        formatDateISO(oneYearAgo),
        formatDateISO(today)
      ),
    ]);

    const treasury3M = this.processTreasuryYield(treasury3MData);
    const treasury6M = this.processTreasuryYield(treasury6MData);
    const treasury2Y = this.processTreasuryYield(treasury2YData);
    const treasury5Y = this.processTreasuryYield(treasury5YData);
    const treasury10Y = this.processTreasuryYield(treasury10YData);
    const treasury30Y = this.processTreasuryYield(treasury30YData);

    const yieldCurve = this.calculateYieldCurve(
      treasury2YData,
      treasury10YData,
      treasury2Y,
      treasury10Y
    );

    const fedPolicy = this.calculateFedPolicy(fedFundsData);

    const warnings = this.generateWarnings(
      treasury2Y,
      treasury10Y,
      treasury30Y,
      yieldCurve
    );

    return {
      timestamp: new Date().toISOString(),
      treasuries: {
        "2_year": treasury2Y,
        "10_year": treasury10Y,
        "30_year": treasury30Y,
        "3_month": treasury3M.yield !== null ? treasury3M : undefined,
        "6_month": treasury6M.yield !== null ? treasury6M : undefined,
        "5_year": treasury5Y.yield !== null ? treasury5Y : undefined,
      },
      yield_curve: yieldCurve,
      fed_policy: fedPolicy,
      warnings,
    };
  }
}

export const interestRatesService = new InterestRatesService();
