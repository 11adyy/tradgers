/**
 * @fileoverview Screener type definitions.
 * Defines types for stock screener queries and responses.
 * Includes operators, queries, and result types.
 */

export type ComparisonOperator =
  | "EQ"
  | "GT"
  | "LT"
  | "GTE"
  | "LTE"
  | "BTWN"
  | "IS-IN";
export type LogicalOperator = "AND" | "OR";
export type QueryOperator = ComparisonOperator | LogicalOperator;

export type EquityFieldCategory =
  | "eq_fields"
  | "price"
  | "trading"
  | "short_interest"
  | "valuation"
  | "profitability"
  | "leverage"
  | "liquidity"
  | "income_statement"
  | "balance_sheet"
  | "cash_flow"
  | "esg"
  | "technical"
  | "analyst"
  | "institutional"
  | "sentiment"
  | "efficiency"
  | "quality"
  | "etf";

export interface EquityQueryDict {
  operator: string;
  operands: Array<EquityQueryDict | string | number>;
}

export interface ScreenerRequest {
  offset?: number;
  size?: number;
  sortField?: string;
  sortType?: "ASC" | "DESC";
  quoteType?: "EQUITY" | "MUTUALFUND" | "ETF";
  query?: EquityQueryDict;
  userId?: string;
  userIdType?: string;
}

export interface ScreenerQuote {
  symbol: string;
  shortName?: string;
  longName?: string;
  regularMarketPrice?: number;
  regularMarketChange?: number;
  regularMarketChangePercent?: number;
  regularMarketVolume?: number;
  marketCap?: number;
  fiftyTwoWeekHigh?: number;
  fiftyTwoWeekLow?: number;
  trailingPE?: number;
  priceToBook?: number;
  sector?: string;
  industry?: string;
  exchange?: string;

  quoteType?: string;

  // ETF Specific
  netAssets?: number;
  ytdReturn?: number;
  trailingThreeMonthReturns?: number;
  trailingAnnualDividendYield?: number;

  [key: string]: string | number | boolean | undefined;
}

export interface ScreenerResult {
  id: string;
  title: string;
  description: string;
  canonicalName: string;
  criteriaMeta: {
    size: number;
    offset: number;
    sortField: string;
    sortType: string;
    quoteType: string;
    topOperator: string;
  };
  rawCriteria: string;
  start: number;
  count: number;
  total: number;
  quotes: ScreenerQuote[];
}

export interface ScreenerResponse {
  finance: {
    result: ScreenerResult[];
    error: null | {
      code: string;
      description: string;
    };
  };
}

export interface ScreenerResultFormatted {
  total: number;
  count: number;
  offset: number;
  quotes: ScreenerQuote[];
  criteria: {
    sortField: string;
    sortType: string;
    query: string;
  };
}

export type Operand = QueryBase | string | number;

export type QueryOperand = EquityQueryDict | string | number;

export class ValueError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValueError";
  }
}

export abstract class QueryBase {
  public operator: string;
  public operands: Operand[];

  protected abstract createInstance(
    operator: string,
    operands: Operand[]
  ): QueryBase;

  constructor(operator: string, operands: Operand[]) {
    this.operator = operator.toUpperCase();

    if (!Array.isArray(operands)) {
      throw new TypeError("Invalid operand type - must be an array");
    }
    if (operands.length <= 0) {
      throw new ValueError(
        "Invalid field for Query - operands cannot be empty"
      );
    }

    if (this.operator === "IS-IN") {
      this.validateIsInOperand(operands);
    } else if (this.operator === "OR" || this.operator === "AND") {
      this.validateOrAndOperand(operands);
    } else if (this.operator === "EQ") {
      this.validateEqOperand(operands);
    } else if (this.operator === "BTWN") {
      this.validateBtwnOperand(operands);
    } else if (["GT", "LT", "GTE", "LTE"].includes(this.operator)) {
      this.validateGtLt(operands);
    } else {
      throw new ValueError("Invalid Operator Value");
    }

    this.operands = operands;
  }

  abstract get validFields(): Record<string, string[]>;
  abstract get validValues(): Record<string, (string | number)[]>;

  private validateOrAndOperand(operands: Operand[]): void {
    if (operands.length <= 1) {
      throw new ValueError("Operand must be length longer than 1 for OR/AND");
    }
    if (!operands.every(e => e instanceof QueryBase)) {
      throw new TypeError(`Operand must be type QueryBase for OR/AND`);
    }
  }

  private validateEqOperand(operands: Operand[]): void {
    if (operands.length !== 2) {
      throw new ValueError("Operand must be length 2 for EQ");
    }

    const field = operands[0] as string;
    const value = operands[1];

    const isValidField = Object.values(this.validFields).some(fields =>
      fields.includes(field)
    );
    if (!isValidField) {
      throw new ValueError(
        `Invalid field for ${this.constructor.name}: "${field}"`
      );
    }

    if (field in this.validValues) {
      const validVals = this.validValues[field];
      if (validVals && !validVals.includes(value as string | number)) {
        throw new ValueError(
          `Invalid EQ value "${value}" for field "${field}"`
        );
      }
    }
  }

  private validateBtwnOperand(operands: Operand[]): void {
    if (operands.length !== 3) {
      throw new ValueError("Operand must be length 3 for BTWN");
    }

    const field = operands[0] as string;
    const min = operands[1];
    const max = operands[2];

    const isValidField = Object.values(this.validFields).some(fields =>
      fields.includes(field)
    );
    if (!isValidField) {
      throw new ValueError(
        `Invalid field for ${this.constructor.name}: "${field}"`
      );
    }

    if (typeof min !== "number") {
      throw new TypeError(
        "Invalid comparison type for BTWN - min must be a number"
      );
    }
    if (typeof max !== "number") {
      throw new TypeError(
        "Invalid comparison type for BTWN - max must be a number"
      );
    }
  }

  private validateGtLt(operands: Operand[]): void {
    if (operands.length !== 2) {
      throw new ValueError("Operand must be length 2 for GT/LT/GTE/LTE");
    }

    const field = operands[0] as string;
    const value = operands[1];

    const isValidField = Object.values(this.validFields).some(fields =>
      fields.includes(field)
    );
    if (!isValidField) {
      throw new ValueError(
        `Invalid field for ${this.constructor.name}: "${field}"`
      );
    }

    if (typeof value !== "number") {
      throw new TypeError(
        "Invalid comparison type for GT/LT/GTE/LTE - value must be a number"
      );
    }
  }

  private validateIsInOperand(operands: Operand[]): void {
    if (operands.length < 2) {
      throw new ValueError("Operand must be length 2+ for IS-IN");
    }

    const field = operands[0] as string;
    const values = operands.slice(1);

    const isValidField = Object.values(this.validFields).some(fields =>
      fields.includes(field)
    );
    if (!isValidField) {
      throw new ValueError(
        `Invalid field for ${this.constructor.name}: "${field}"`
      );
    }

    if (field in this.validValues) {
      const validVals = this.validValues[field];
      if (validVals) {
        for (const value of values) {
          if (!validVals.includes(value as string | number)) {
            throw new ValueError(
              `Invalid IS-IN value "${value}" for field "${field}"`
            );
          }
        }
      }
    }
  }

  toDict(): EquityQueryDict {
    let op = this.operator;
    let ops: Operand[] = this.operands;

    if (this.operator === "IS-IN") {
      op = "OR";
      const field = this.operands[0];
      if (field === undefined) {
        throw new ValueError("IS-IN operator requires at least one operand");
      }
      const values = this.operands.slice(1);
      ops = values.map(v => this.createInstance("EQ", [field, v]));
    }

    return {
      operator: op,
      operands: ops.map(o => (o instanceof QueryBase ? o.toDict() : o)),
    };
  }

  toString(indent: number = 0): string {
    const indentStr = "  ".repeat(indent);
    const className = this.constructor.name;

    if (this.operands.some(op => op instanceof QueryBase)) {
      const operandsStr = this.operands
        .map(op => {
          if (op instanceof QueryBase) {
            return `${indentStr}  ${op.toString(indent + 1)}`;
          }
          return `${indentStr}  ${JSON.stringify(op)}`;
        })
        .join(",\n");
      return `${className}(${this.operator}, [\n${operandsStr}\n${indentStr}])`;
    } else {
      return `${className}(${this.operator}, ${JSON.stringify(this.operands)})`;
    }
  }
}
