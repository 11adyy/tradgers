/**
 * @fileoverview Pure quote-synthesis helper.
 * Extracted so unit tests can import without pulling in client modules
 * (yahoo/libcurl) that pull native bindings into the test runtime.
 *
 * Mirrors the inline logic in stock-data.ts fetchSingleStockDetails (lines 123-131).
 * Keep in sync with that call site.
 */

export function synthesizeBidAsk(
    currentPrice: number,
    alpacaQuote: { bp?: number; ap?: number } | null,
): { bid: number; ask: number } {
    if (alpacaQuote) {
        return {
            bid: alpacaQuote.bp ?? currentPrice * 0.999,
            ask: alpacaQuote.ap ?? currentPrice * 1.001,
        };
    }
    return {
        bid: currentPrice * 0.999,
        ask: currentPrice * 1.001,
    };
}
