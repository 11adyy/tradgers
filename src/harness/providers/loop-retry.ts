/**
 * @fileoverview Shared retry/backoff scaffolding for provider tool loops.
 * Both the OpenAI-compatible loop (tool-loop.ts) and the Gemini loop
 * (gemini-provider.ts) need: (a) per-API-call retry with exponential backoff,
 * (b) outer attempt loop with linear backoff, (c) context-overflow short-circuit.
 * This module owns those policies; the providers own the message-shape work.
 */

import { sleep, logInfo, logError, isContextOverflowError } from "../core/utils.js";

export const API_RETRIES = 3;
export const API_RETRY_BASE_MS = 2000;

export async function withApiRetries<T>(
    providerLabel: string,
    op: () => Promise<T>,
): Promise<T> {
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= API_RETRIES; attempt++) {
        try {
            logInfo(`API call attempt ${attempt}/${API_RETRIES}`);
            const result = await op();
            logInfo("API call successful");
            return result;
        } catch (error) {
            lastError = error instanceof Error ? error : new Error(String(error));
            logError(`API attempt ${attempt} failed`, lastError);

            if (isContextOverflowError(lastError)) {
                logError(
                    `${providerLabel}: Context overflow detected — aborting retries`,
                    lastError,
                );
                throw lastError;
            }

            if (attempt < API_RETRIES) {
                const delay = API_RETRY_BASE_MS * attempt;
                logInfo(`Waiting ${delay / 1000}s before retry`);
                await sleep(delay);
            }
        }
    }

    throw lastError ?? new Error(`Failed to get response from ${providerLabel}`);
}

export interface OuterRetryOptions {
    providerLabel: string;
    maxRetries: number;
    retryDelayMs: number;
}

export async function runWithOuterRetries(
    opts: OuterRetryOptions,
    body: (attempt: number) => Promise<string>,
): Promise<string> {
    let lastError: Error | null = null;
    const { providerLabel, maxRetries, retryDelayMs } = opts;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            logInfo(`${providerLabel} generation attempt ${attempt}/${maxRetries}`);
            return await body(attempt);
        } catch (error) {
            lastError = error instanceof Error ? error : new Error(String(error));
            logError(`Attempt ${attempt} failed`, lastError);

            if (isContextOverflowError(lastError)) {
                logError(
                    `${providerLabel}: Context overflow — aborting outer retries`,
                    lastError,
                );
                break;
            }

            if (attempt < maxRetries) {
                const delay = retryDelayMs * attempt;
                logInfo(`Waiting ${delay / 1000}s before retry`);
                await sleep(delay);
            }
        }
    }

    logError(`All ${maxRetries} attempts failed`, lastError);
    throw lastError ?? new Error(`${providerLabel}: Failed to generate content`);
}
