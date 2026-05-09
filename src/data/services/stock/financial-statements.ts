/**
 * @fileoverview Financial statements service.
 * Fetches and processes financial statement data from Yahoo Finance.
 * Provides income statements, balance sheets, and cash flow statements.
 */

import { yahooFinanceService, type YahooModule } from "../yahoo";
import {
  getDateFromEntry,
  getRawValue,
  getRawValueNonZero,
} from "../../utils/data-utils";
import type {
  FinancialStatementsResult,
  AnnualReport,
  QuarterlyReport,
  FinancialSummary,
  FinancialStatementsData,
} from "../../types/results";
import type {
  YahooFinancialStatementsResult,
  YahooFinancialStatementEntry,
  YahooFinancialDataModule,
} from "../../types/yahoo";

export class FinancialStatementsService {
  private readonly FINANCIAL_MODULES: YahooModule[] = [
    "financialData",
    "incomeStatementHistory",
    "incomeStatementHistoryQuarterly",
    "balanceSheetHistory",
    "balanceSheetHistoryQuarterly",
    "cashflowStatementHistory",
    "cashflowStatementHistoryQuarterly",
  ];

  private async fetchSingleFinancialStatements(
    symbol: string
  ): Promise<FinancialStatementsData> {
    const quoteSummary =
      await yahooFinanceService.fetchModules<YahooFinancialStatementsResult>(
        symbol,
        this.FINANCIAL_MODULES
      );

    const financialData = quoteSummary.financialData;
    const incomeHistory =
      quoteSummary.incomeStatementHistory?.incomeStatementHistory || [];
    const balanceHistory =
      quoteSummary.balanceSheetHistory?.balanceSheetStatements || [];
    const cashflowHistory =
      quoteSummary.cashflowStatementHistory?.cashflowStatements || [];

    const annualReports: AnnualReport[] = this.buildAnnualReports(
      incomeHistory,
      balanceHistory,
      cashflowHistory,
      financialData
    );

    const incomeQuarterly =
      quoteSummary.incomeStatementHistoryQuarterly?.incomeStatementHistory ||
      [];
    const balanceQuarterly =
      quoteSummary.balanceSheetHistoryQuarterly?.balanceSheetStatements || [];
    const cashflowQuarterly =
      quoteSummary.cashflowStatementHistoryQuarterly?.cashflowStatements || [];

    const quarterlyReports: QuarterlyReport[] = this.buildQuarterlyReports(
      incomeQuarterly,
      balanceQuarterly,
      cashflowQuarterly
    );

    const summary: FinancialSummary = this.buildFinancialSummary(
      annualReports,
      quarterlyReports,
      financialData
    );

    return {
      symbol,
      currency: financialData?.financialCurrency || "USD",
      annual_reports: annualReports,
      quarterly_reports: quarterlyReports,
      summary,
    };
  }

  private findMatchingStatementByDate(
    statements: unknown[],
    targetDate: string
  ): Record<string, unknown> {
    if (!targetDate || !statements.length) return {};

    for (const stmt of statements) {
      const stmtDate = getDateFromEntry(stmt as YahooFinancialStatementEntry);
      if (stmtDate === targetDate) {
        return stmt as Record<string, unknown>;
      }
    }

    const targetYear = new Date(targetDate).getFullYear();
    for (const stmt of statements) {
      const stmtDate = getDateFromEntry(stmt as YahooFinancialStatementEntry);
      if (stmtDate && new Date(stmtDate).getFullYear() === targetYear) {
        return stmt as Record<string, unknown>;
      }
    }

    return {};
  }

  private buildAnnualReports(
    incomeHistory: unknown[],
    balanceHistory: unknown[],
    cashflowHistory: unknown[],
    financialData: YahooFinancialDataModule | undefined
  ): AnnualReport[] {
    return incomeHistory.map((income, index) => {
      const incomeData = income as Record<string, unknown>;
      const dateStr = getDateFromEntry(income as YahooFinancialStatementEntry);

      const balanceData = this.findMatchingStatementByDate(
        balanceHistory,
        dateStr
      );
      const cashflowData = this.findMatchingStatementByDate(
        cashflowHistory,
        dateStr
      );

      const totalRevenue = getRawValue<number>(incomeData, "totalRevenue");
      let grossProfit = getRawValueNonZero<number>(incomeData, "grossProfit");
      let operatingIncome = getRawValueNonZero<number>(
        incomeData,
        "operatingIncome"
      );
      const netIncome = getRawValue<number>(incomeData, "netIncome");
      const stockholdersEquity = getRawValueNonZero<number>(
        balanceData,
        "totalStockholderEquity"
      );
      const totalAssets = getRawValueNonZero<number>(
        balanceData,
        "totalAssets"
      );
      const shortLongTermDebt = getRawValueNonZero<number>(
        balanceData,
        "shortLongTermDebt"
      );
      const longTermDebt = getRawValueNonZero<number>(
        balanceData,
        "longTermDebt"
      );
      let totalDebt = getRawValueNonZero<number>(balanceData, "totalDebt");
      if (totalDebt === undefined && (shortLongTermDebt || longTermDebt)) {
        totalDebt = (shortLongTermDebt || 0) + (longTermDebt || 0);
      }
      let operatingCashFlow = getRawValueNonZero<number>(
        cashflowData,
        "totalCashFromOperatingActivities"
      );
      let capEx = getRawValueNonZero<number>(
        cashflowData,
        "capitalExpenditures"
      );

      if (index === 0 && financialData) {
        if (
          (grossProfit === undefined || grossProfit === 0) &&
          financialData.grossProfits?.raw !== undefined
        ) {
          grossProfit = financialData.grossProfits.raw;
        }
        if (
          operatingCashFlow === undefined &&
          financialData.operatingCashflow?.raw !== undefined
        ) {
          operatingCashFlow = financialData.operatingCashflow.raw;
        }
        if (
          (totalDebt === undefined || totalDebt === 0) &&
          financialData.totalDebt?.raw !== undefined
        ) {
          totalDebt = financialData.totalDebt.raw;
        }
      }

      let costOfRevenue = getRawValueNonZero<number>(
        incomeData,
        "costOfRevenue"
      );
      if (
        (grossProfit === undefined || grossProfit === 0) &&
        totalRevenue &&
        costOfRevenue &&
        costOfRevenue > 0
      ) {
        grossProfit = totalRevenue - costOfRevenue;
      }
      if (
        (costOfRevenue === undefined || costOfRevenue === 0) &&
        totalRevenue &&
        grossProfit &&
        grossProfit > 0
      ) {
        costOfRevenue = totalRevenue - grossProfit;
      }

      const fiscalYear = dateStr
        ? new Date(dateStr).getFullYear().toString()
        : "";

      let grossMargin: number | undefined;
      let operatingMargin: number | undefined;
      let netMargin: number | undefined;

      if (index === 0 && financialData) {
        if (financialData.grossMargins?.raw !== undefined) {
          grossMargin = Number(
            (financialData.grossMargins.raw * 100).toFixed(2)
          );
        }
        if (financialData.operatingMargins?.raw !== undefined) {
          operatingMargin = Number(
            (financialData.operatingMargins.raw * 100).toFixed(2)
          );
        }
        if (financialData.profitMargins?.raw !== undefined) {
          netMargin = Number(
            (financialData.profitMargins.raw * 100).toFixed(2)
          );
        }
      }

      if (grossMargin === undefined && grossProfit && totalRevenue) {
        grossMargin = Number(((grossProfit / totalRevenue) * 100).toFixed(2));
      }
      if (operatingMargin === undefined && operatingIncome && totalRevenue) {
        operatingMargin = Number(
          ((operatingIncome / totalRevenue) * 100).toFixed(2)
        );
      }
      if (netMargin === undefined && netIncome && totalRevenue) {
        netMargin = Number(((netIncome / totalRevenue) * 100).toFixed(2));
      }

      let freeCashFlow: number | undefined;
      if (index === 0 && financialData?.freeCashflow?.raw !== undefined) {
        freeCashFlow = financialData.freeCashflow.raw;
      } else if (operatingCashFlow !== undefined) {
        freeCashFlow = operatingCashFlow - Math.abs(capEx || 0);
      }

      const capitalExpenditures =
        capEx !== undefined ? Math.abs(capEx) : undefined;

      return {
        fiscal_year: fiscalYear,
        fiscal_date_ending: dateStr,
        total_revenue: totalRevenue,
        cost_of_revenue: costOfRevenue,
        gross_profit: grossProfit,
        operating_expenses: getRawValueNonZero<number>(
          incomeData,
          "totalOperatingExpenses"
        ),
        operating_income: operatingIncome,
        interest_expense: getRawValueNonZero<number>(
          incomeData,
          "interestExpense"
        ),
        net_income: netIncome,
        total_assets: totalAssets,
        total_current_assets: getRawValue<number>(
          balanceData,
          "totalCurrentAssets"
        ),
        cash_and_equivalents: getRawValue<number>(balanceData, "cash"),
        total_liabilities: getRawValue<number>(balanceData, "totalLiab"),
        total_current_liabilities: getRawValue<number>(
          balanceData,
          "totalCurrentLiabilities"
        ),
        total_debt: totalDebt,
        stockholders_equity: stockholdersEquity,
        operating_cash_flow: operatingCashFlow,
        capital_expenditures: capitalExpenditures,
        free_cash_flow: freeCashFlow,
        gross_margin: grossMargin,
        operating_margin: operatingMargin,
        net_margin: netMargin,
        roe:
          netIncome && stockholdersEquity
            ? Number(((netIncome / stockholdersEquity) * 100).toFixed(2))
            : undefined,
        roa:
          netIncome && totalAssets
            ? Number(((netIncome / totalAssets) * 100).toFixed(2))
            : undefined,
        debt_to_equity:
          totalDebt && stockholdersEquity
            ? Number((totalDebt / stockholdersEquity).toFixed(2))
            : undefined,
      };
    });
  }

  private buildQuarterlyReports(
    incomeQuarterly: unknown[],
    balanceQuarterly: unknown[],
    cashflowQuarterly: unknown[]
  ): QuarterlyReport[] {
    return incomeQuarterly.map(income => {
      const incomeData = income as Record<string, unknown>;
      const dateStr = getDateFromEntry(income as YahooFinancialStatementEntry);

      const balanceData = this.findMatchingStatementByDate(
        balanceQuarterly,
        dateStr
      );
      const cashflowData = this.findMatchingStatementByDate(
        cashflowQuarterly,
        dateStr
      );

      const totalRevenue = getRawValue<number>(incomeData, "totalRevenue");
      let grossProfit = getRawValueNonZero<number>(incomeData, "grossProfit");
      const operatingIncome = getRawValueNonZero<number>(
        incomeData,
        "operatingIncome"
      );
      const netIncome = getRawValue<number>(incomeData, "netIncome");
      const operatingCashFlow = getRawValueNonZero<number>(
        cashflowData,
        "totalCashFromOperatingActivities"
      );
      const capEx = getRawValueNonZero<number>(
        cashflowData,
        "capitalExpenditures"
      );
      const shortLongTermDebt = getRawValueNonZero<number>(
        balanceData,
        "shortLongTermDebt"
      );
      const longTermDebt = getRawValueNonZero<number>(
        balanceData,
        "longTermDebt"
      );
      let totalDebt = getRawValueNonZero<number>(balanceData, "totalDebt");
      if (totalDebt === undefined && (shortLongTermDebt || longTermDebt)) {
        totalDebt = (shortLongTermDebt || 0) + (longTermDebt || 0);
      }

      const costOfRevenue = getRawValueNonZero<number>(
        incomeData,
        "costOfRevenue"
      );
      if (
        (grossProfit === undefined || grossProfit === 0) &&
        totalRevenue &&
        costOfRevenue &&
        costOfRevenue > 0
      ) {
        grossProfit = totalRevenue - costOfRevenue;
      }

      const grossMargin =
        grossProfit && totalRevenue
          ? Number(((grossProfit / totalRevenue) * 100).toFixed(2))
          : undefined;
      const operatingMargin =
        operatingIncome && totalRevenue
          ? Number(((operatingIncome / totalRevenue) * 100).toFixed(2))
          : undefined;
      const netMargin =
        netIncome && totalRevenue
          ? Number(((netIncome / totalRevenue) * 100).toFixed(2))
          : undefined;

      const capitalExpenditures =
        capEx !== undefined ? Math.abs(capEx) : undefined;

      const freeCashFlow =
        operatingCashFlow !== undefined
          ? operatingCashFlow - Math.abs(capEx || 0)
          : undefined;

      return {
        fiscal_quarter: dateStr,
        fiscal_date_ending: dateStr,
        total_revenue: totalRevenue,
        gross_profit: grossProfit,
        operating_income: operatingIncome,
        net_income: netIncome,
        gross_margin: grossMargin,
        operating_margin: operatingMargin,
        net_margin: netMargin,
        operating_cash_flow: operatingCashFlow,
        capital_expenditures: capitalExpenditures,
        free_cash_flow: freeCashFlow,
        total_assets: getRawValue<number>(balanceData, "totalAssets"),
        total_liabilities: getRawValue<number>(balanceData, "totalLiab"),
        stockholders_equity: getRawValue<number>(
          balanceData,
          "totalStockholderEquity"
        ),
        total_debt: totalDebt,
        cash_and_equivalents: getRawValue<number>(balanceData, "cash"),
      };
    });
  }

  private buildFinancialSummary(
    annualReports: AnnualReport[],
    quarterlyReports: QuarterlyReport[],
    financialData: YahooFinancialDataModule | undefined
  ): FinancialSummary {
    const summary: FinancialSummary = {
      quarters_analyzed: quarterlyReports.length,
      years_analyzed: annualReports.length,
      cash_flow_positive: (annualReports[0]?.operating_cash_flow || 0) > 0,
    };

    if (financialData) {
      if (financialData.revenueGrowth?.raw !== undefined) {
        summary.revenue_growth_1y = Number(
          (financialData.revenueGrowth.raw * 100).toFixed(2)
        );
      }
      if (financialData.earningsGrowth?.raw !== undefined) {
        summary.earnings_growth_1y = Number(
          (financialData.earningsGrowth.raw * 100).toFixed(2)
        );
      }
    }

    if (summary.revenue_growth_1y === undefined && annualReports.length >= 2) {
      const latest = annualReports[0];
      const prev = annualReports[1];
      if (latest?.total_revenue && prev?.total_revenue) {
        summary.revenue_growth_1y = Number(
          (
            ((latest.total_revenue - prev.total_revenue) / prev.total_revenue) *
            100
          ).toFixed(2)
        );
      }
    }

    if (summary.earnings_growth_1y === undefined && annualReports.length >= 2) {
      const latest = annualReports[0];
      const prev = annualReports[1];
      if (latest?.net_income && prev?.net_income) {
        summary.earnings_growth_1y = Number(
          (
            ((latest.net_income - prev.net_income) /
              Math.abs(prev.net_income)) *
            100
          ).toFixed(2)
        );
      }
    }

    return summary;
  }

  async getFinancialStatements(
    symbols: string[]
  ): Promise<FinancialStatementsResult[]> {
    const results: FinancialStatementsResult[] = [];

    for (const sym of symbols) {
      const symbol = sym.toUpperCase();
      try {
        const data = await this.fetchSingleFinancialStatements(symbol);
        results.push({
          symbol,
          success: true,
          data,
        });
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Unknown error";
        results.push({
          symbol,
          success: false,
          error: `Failed to fetch financial statements for ${symbol}: ${errorMessage}`,
        });
      }
    }

    return results;
  }
}

export const financialStatementsService = new FinancialStatementsService();
