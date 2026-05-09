/**
 * @fileoverview Summary builder utility.
 * Provides fluent API for building formatted text summaries.
 * Used throughout application for consistent output formatting.
 */

export class SummaryBuilder {
  private parts: string[] = [];

  add(text: string): this {
    this.parts.push(text);
    return this;
  }

  addIf(condition: boolean, text: string): this {
    if (condition) this.parts.push(text);
    return this;
  }

  addFirst(text: string): this {
    this.parts.unshift(text);
    return this;
  }

  build(joinChar = ", ", endChar = "."): string {
    if (this.parts.length === 0) return "";
    const joined = this.parts.join(joinChar);
    return joined.charAt(0).toUpperCase() + joined.slice(1) + endChar;
  }

  buildWithPrefix(prefix: string, joinChar = ", ", endChar = "."): string {
    if (this.parts.length === 0) return prefix + endChar;
    return prefix + " " + this.parts.join(joinChar) + endChar;
  }

  get length(): number {
    return this.parts.length;
  }
}
