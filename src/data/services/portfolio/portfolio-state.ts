/**
 * @fileoverview Portfolio state management service.
 * Fetches and aggregates portfolio state from Alpaca.
 * Provides portfolio summary, positions, and account information.
 */

import { alpacaClient } from "../../clients/alpaca";
import type { PortfolioState } from "../../types";
import { calculateSummary } from "./portfolio-summary";

export { calculateSummary };

export async function getPortfolioState(): Promise<PortfolioState> {
  const [account, positions] = await Promise.all([
    alpacaClient.getAccount(),
    alpacaClient.getPositions(),
  ]);

  const summary = calculateSummary(account.equity, account.cash, positions);

  return {
    account,
    positions,
    summary,
  };
}

export const portfolioService = {
  getPortfolioState,
};
