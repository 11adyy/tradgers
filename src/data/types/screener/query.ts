/**
 * @fileoverview Screener query builder.
 * Provides fluent API for building stock screener queries.
 * Supports complex nested queries with multiple criteria.
 */

import { EQUITY_SCREENER_FIELDS, EQUITY_SCREENER_EQ_MAP } from "./fields";
import { QueryBase, type Operand } from "./types";

export class EquityQuery extends QueryBase {
  protected createInstance(operator: string, operands: Operand[]): EquityQuery {
    return new EquityQuery(operator, operands);
  }

  get validFields(): Record<string, string[]> {
    return EQUITY_SCREENER_FIELDS;
  }

  get validValues(): Record<string, (string | number)[]> {
    return EQUITY_SCREENER_EQ_MAP;
  }
}
