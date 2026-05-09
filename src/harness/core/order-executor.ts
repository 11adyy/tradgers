import * as fs from "fs";
import * as path from "path";
import { logInfo, logError } from "./utils.js";
import {
    parseConstructorResult,
    type ConstructorResult,
} from "../agents/constructor-agent.js";

export type { ConstructorResult } from "../agents/constructor-agent.js";

export type TradeOrder = ConstructorResult["trade_orders"][number];

export interface AlpacaCredentials {
    apiKey: string;
    secretKey: string;
    baseUrl: string;
}

export interface AlpacaOrderRequest {
    symbol: string;
    side: "buy" | "sell";
    type: "market" | "limit" | "stop" | "stop_limit";
    time_in_force: "day" | "gtc" | "opg" | "cls" | "ioc" | "fok";
    qty?: string;
    notional?: string;
}

interface AlpacaOrderResponse {
    id: string;
    client_order_id: string;
    status: string;
    symbol: string;
    side: string;
    qty: string;
    filled_qty: string;
    type: string;
    filled_avg_price: string | null;
    created_at: string;
}

export interface OrderExecutionResult {
    order: TradeOrder;
    alpacaOrder?: AlpacaOrderRequest;
    response?: AlpacaOrderResponse;
    success: boolean;
    error?: string;
    dryRun: boolean;
}

export interface ExecutionSummary {
    model: string;
    constructionId: string;
    timestamp: string;
    dryRun: boolean;
    totalOrders: number;
    successful: number;
    failed: number;
    sellOrders: number;
    buyOrders: number;
    results: OrderExecutionResult[];
}

async function placeAlpacaOrder(
    credentials: AlpacaCredentials,
    order: AlpacaOrderRequest
): Promise<AlpacaOrderResponse> {
    const response = await fetch(`${credentials.baseUrl}/v2/orders`, {
        method: "POST",
        headers: {
            "APCA-API-KEY-ID": credentials.apiKey,
            "APCA-API-SECRET-KEY": credentials.secretKey,
            "Content-Type": "application/json",
        },
        body: JSON.stringify(order),
    });

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Alpaca API error ${response.status}: ${errorText}`);
    }

    return response.json() as Promise<AlpacaOrderResponse>;
}

async function closePosition(
    credentials: AlpacaCredentials,
    symbol: string
): Promise<AlpacaOrderResponse> {
    const response = await fetch(`${credentials.baseUrl}/v2/positions/${symbol}`, {
        method: "DELETE",
        headers: {
            "APCA-API-KEY-ID": credentials.apiKey,
            "APCA-API-SECRET-KEY": credentials.secretKey,
        },
    });

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Alpaca API error ${response.status}: ${errorText}`);
    }

    return response.json() as Promise<AlpacaOrderResponse>;
}

interface AlpacaPosition {
    symbol: string;
    qty: string;
    qty_available: string;
}

async function fetchPositions(
    credentials: AlpacaCredentials
): Promise<Map<string, number>> {
    const response = await fetch(`${credentials.baseUrl}/v2/positions`, {
        headers: {
            "APCA-API-KEY-ID": credentials.apiKey,
            "APCA-API-SECRET-KEY": credentials.secretKey,
        },
    });

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Alpaca API error ${response.status}: ${errorText}`);
    }

    const positions = (await response.json()) as AlpacaPosition[];
    const map = new Map<string, number>();
    for (const pos of positions) {
        map.set(pos.symbol, parseFloat(pos.qty_available));
    }
    return map;
}

function shouldClosePosition(
    order: TradeOrder,
    availableQty: number | undefined
): boolean {
    if (order.close_position) return true;

    // If we know the available qty and the sell qty >= available, close the whole position
    if (availableQty !== undefined && order.sizing.qty) {
        if (order.sizing.qty >= availableQty) return true;
    }

    const rationale = order.rationale.toLowerCase();
    return rationale.includes("full exit") || rationale.includes("not in target portfolio");
}

export function convertToAlpacaOrder(tradeOrder: TradeOrder): AlpacaOrderRequest {
    const order: AlpacaOrderRequest = {
        symbol: tradeOrder.ticker,
        side: tradeOrder.side.toLowerCase() as "buy" | "sell",
        type: "market",
        time_in_force: "day",
    };

    if (tradeOrder.sizing.method === "QTY" && tradeOrder.sizing.qty) {
        order.qty = String(tradeOrder.sizing.qty);
    } else if (tradeOrder.sizing.method === "NOTIONAL" && tradeOrder.sizing.notional) {
        order.notional = String(tradeOrder.sizing.notional);
    } else {
        throw new Error(`Invalid sizing for ${tradeOrder.ticker}: ${JSON.stringify(tradeOrder.sizing)}`);
    }

    return order;
}

export async function executeOrders(
    credentials: AlpacaCredentials,
    constructorResult: ConstructorResult,
    options: {
        model: string;
        dryRun: boolean;
        resultsDir?: string;
    }
): Promise<ExecutionSummary> {
    const { model, dryRun, resultsDir } = options;
    const { trade_orders } = constructorResult;

    logInfo(`Order Execution Starting`, {
        model,
        mode: dryRun ? "DRY_RUN" : "LIVE",
        constructionId: constructorResult.construction_id,
        totalOrders: trade_orders.length,
    });

    // Sort orders by sequence
    const sortedOrders = [...trade_orders].sort((a, b) => a.order_sequence - b.order_sequence);
    const sellOrders = sortedOrders.filter(o => o.side.toUpperCase() === "SELL");
    const buyOrders = sortedOrders.filter(o => o.side.toUpperCase() === "BUY");

    logInfo(`Order breakdown`, { sellOrders: sellOrders.length, buyOrders: buyOrders.length });

    const results: OrderExecutionResult[] = [];

    // Fetch current positions to detect full exits deterministically
    let positionQtyMap = new Map<string, number>();
    if (sellOrders.length > 0) {
        try {
            positionQtyMap = await fetchPositions(credentials);
            logInfo(`Fetched positions for sell validation`, { positionCount: positionQtyMap.size });
        } catch (error) {
            logError(`Failed to fetch positions, falling back to flag/rationale detection`, error);
        }
    }

    // Execute SELL orders first
    for (const order of sellOrders) {
        try {
            const availableQty = positionQtyMap.get(order.ticker.toUpperCase());
            const isClosePosition = shouldClosePosition(order, availableQty);

            if (isClosePosition) {
                logInfo(`Processing CLOSE POSITION order`, { ticker: order.ticker });

                if (dryRun) {
                    results.push({
                        order,
                        success: true,
                        dryRun: true,
                    });
                } else {
                    const response = await closePosition(credentials, order.ticker);
                    results.push({
                        order,
                        response,
                        success: true,
                        dryRun: false,
                    });
                    logInfo(`CLOSE POSITION placed`, { ticker: order.ticker, orderId: response.id, status: response.status });
                }
            } else {
                const alpacaOrder = convertToAlpacaOrder(order);
                logInfo(`Processing SELL order`, { ticker: order.ticker, qty: alpacaOrder.qty });

                if (dryRun) {
                    results.push({
                        order,
                        alpacaOrder,
                        success: true,
                        dryRun: true,
                    });
                } else {
                    const response = await placeAlpacaOrder(credentials, alpacaOrder);
                    results.push({
                        order,
                        alpacaOrder,
                        response,
                        success: true,
                        dryRun: false,
                    });
                    logInfo(`SELL order placed`, { ticker: order.ticker, orderId: response.id, status: response.status });
                }
            }
        } catch (error) {
            const errorMsg = error instanceof Error ? error.message : String(error);
            logError(`SELL order failed`, error, { ticker: order.ticker });
            results.push({
                order,
                success: false,
                error: errorMsg,
                dryRun,
            });
        }
    }

    // Wait for sells to process before buys
    if (!dryRun && sellOrders.length > 0 && buyOrders.length > 0) {
        logInfo(`Waiting for sell orders to settle`, { delayMs: 2000 });
        await new Promise(resolve => setTimeout(resolve, 2000));
    }

    // Execute BUY orders
    for (const order of buyOrders) {
        try {
            const alpacaOrder = convertToAlpacaOrder(order);
            logInfo(`Processing BUY order`, { ticker: order.ticker, notional: alpacaOrder.notional, qty: alpacaOrder.qty });

            if (dryRun) {
                results.push({
                    order,
                    alpacaOrder,
                    success: true,
                    dryRun: true,
                });
            } else {
                const response = await placeAlpacaOrder(credentials, alpacaOrder);
                results.push({
                    order,
                    alpacaOrder,
                    response,
                    success: true,
                    dryRun: false,
                });
                logInfo(`BUY order placed`, { ticker: order.ticker, orderId: response.id, status: response.status });
            }
        } catch (error) {
            const errorMsg = error instanceof Error ? error.message : String(error);
            logError(`BUY order failed`, error, { ticker: order.ticker });
            results.push({
                order,
                success: false,
                error: errorMsg,
                dryRun,
            });
        }
    }

    const successful = results.filter(r => r.success).length;
    const failed = results.filter(r => !r.success).length;

    const summary: ExecutionSummary = {
        model,
        constructionId: constructorResult.construction_id,
        timestamp: new Date().toISOString(),
        dryRun,
        totalOrders: trade_orders.length,
        successful,
        failed,
        sellOrders: sellOrders.length,
        buyOrders: buyOrders.length,
        results,
    };

    logInfo(`Order execution completed`, { model, successful, failed, dryRun });

    // Save results
    if (resultsDir) {
        const timestamp = new Date().toISOString().replace(/:/g, "-").replace(/\..+/, "");
        const resultsPath = path.join(resultsDir, `order-execution-${timestamp}.json`);
        fs.writeFileSync(resultsPath, JSON.stringify(summary, null, 2));
        logInfo(`Results saved`, { path: resultsPath });
    }

    return summary;
}

export function getCredentialsForModel(model: string): AlpacaCredentials {
    const modelKey = model.toUpperCase().replace(/-/g, "_");

    const apiKey = process.env[`ALPACA_API_KEY_${modelKey}`] || process.env.ALPACA_API_KEY;
    const secretKey = process.env[`ALPACA_SECRET_KEY_${modelKey}`] || process.env.ALPACA_SECRET_KEY;

    // SAFETY: Always use paper trading - ignore any live trading URLs
    const baseUrl = "https://paper-api.alpaca.markets";

    if (!apiKey || !secretKey) {
        throw new Error(`Alpaca credentials not found for model: ${model}. Set ALPACA_API_KEY_${modelKey} and ALPACA_SECRET_KEY_${modelKey} in .env`);
    }

    return { apiKey, secretKey, baseUrl };
}

export function loadConstructorResult(model: string, resultsDir?: string): ConstructorResult | null {
    const dir = resultsDir || path.join(process.cwd(), "results", model);

    if (!fs.existsSync(dir)) {
        logError(`Results directory not found`, new Error("Not found"), { dir });
        return null;
    }

    const files = fs.readdirSync(dir)
        .filter(f => f.startsWith("portfolio-construction-"))
        .sort()
        .reverse();

    if (files.length === 0) {
        logError(`No portfolio construction files found`, new Error("Not found"), { dir });
        return null;
    }

    const filePath = path.join(dir, files[0]);
    logInfo(`Loading constructor result`, { file: files[0] });

    try {
        return parseConstructorResult(fs.readFileSync(filePath, "utf-8"));
    } catch (error) {
        logError(`Failed to parse constructor result`, error, { file: filePath });
        return null;
    }
}
