/**
 * @fileoverview Portfolio calculation services index.
 * Re-exports portfolio allocation and trade order calculation services.
 * Provides single import point for portfolio math tools.
 */

/**
 * Portfolio Calculation Services
 *
 * Math tools for Constructor Agent:
 * - calculate_portfolio_allocation: Normalize weights to meet constraints
 * - calculate_trade_orders: Generate exact trade orders
 */

export {
  portfolioAllocationService,
  calculatePortfolioAllocation,
} from "./portfolio-allocation";
export { tradeOrdersService, calculateTradeOrders } from "./trade-orders";
