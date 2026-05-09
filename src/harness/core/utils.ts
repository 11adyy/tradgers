import type { MacroAnalysis, CondensedMacroContext } from "./types.js";

export const DEFAULT_BATCH_SIZE = 5;

export function getESTTimestamp(): string {
  const now = new Date();
  const estOptions: Intl.DateTimeFormatOptions = {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  };
  const formatter = new Intl.DateTimeFormat("en-US", estOptions);
  const parts = formatter.formatToParts(now);
  const get = (type: string): string =>
    parts.find((p) => p.type === type)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}:${get("second")} EST`;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createBatches<T>(
  items: T[],
  batchSize: number = DEFAULT_BATCH_SIZE,
): T[][] {
  const batches: T[][] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    batches.push(items.slice(i, i + batchSize));
  }
  return batches;
}

export function condenseMacroContext(
  macroContext: MacroAnalysis | string,
): CondensedMacroContext {
  try {
    const macroObj: MacroAnalysis =
      typeof macroContext === "string"
        ? JSON.parse(macroContext)
        : macroContext;

    return {
      market_regime: macroObj.regime?.primary?.classification || "UNKNOWN",
      risk_level: macroObj.risk_assessment?.overall_risk_level ?? 0.5,
      market_summary: macroObj.summary?.one_liner || "",
      top_sectors:
        macroObj.sector_guidance?.favored_sectors?.map((s) => s.sector) || [],
      favored_sectors:
        macroObj.sector_guidance?.favored_sectors?.map((s) => s.sector) || [],
      portfolio_stance:
        macroObj.capital_deployment?.deployment_stance || "MODERATE",
    };
  } catch (error) {
    logWarn("condenseMacroContext: Failed to parse, using defaults", {
      error: error instanceof Error ? error.message : String(error),
      inputType: typeof macroContext,
      inputPreview:
        typeof macroContext === "string"
          ? macroContext.slice(0, 200)
          : "object",
    });
    return {
      market_regime: "UNKNOWN",
      risk_level: 0.5,
      market_summary: "",
      top_sectors: [],
      favored_sectors: [],
      portfolio_stance: "MODERATE",
    };
  }
}

export function condenseMacroContextToString(
  macroContext: MacroAnalysis | string,
): string {
  return JSON.stringify(condenseMacroContext(macroContext), null, 2);
}

export function sanitizeJsonText(text: string): string {
  let cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  cleaned = cleaned.replace(/<think>[\s\S]*/gi, "").trim();

  const fenceMatch = cleaned.match(/```json\s*([\s\S]*?)\s*```/i);
  if (fenceMatch) return fenceMatch[1].trim();
  const genericFence = cleaned.match(/```\s*([\s\S]*?)\s*```/i);
  if (genericFence) return genericFence[1].trim();

  const jsonMatch = cleaned.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
  if (jsonMatch) return jsonMatch[1].trim();

  return cleaned.trim();
}

export function extractArrayFromResponse<T>(
  parsed: unknown,
  agentName: string = "unknown",
): T[] {
  if (Array.isArray(parsed)) {
    return parsed as T[];
  }

  if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;

    const arrayProps = [
      "analyses",
      "candidates",
      "stocks",
      "results",
      "items",
      "data",
    ];
    for (const prop of arrayProps) {
      if (Array.isArray(obj[prop]) && (obj[prop] as unknown[]).length > 0) {
        logInfo(`${agentName}: Found array in property '${prop}'`, {
          arrayLength: (obj[prop] as unknown[]).length,
        });
        return obj[prop] as T[];
      }
    }

    for (const value of Object.values(obj)) {
      if (Array.isArray(value) && value.length > 0) {
        logInfo(`${agentName}: Found array in wrapped object`, {
          arrayLength: value.length,
        });
        return value as T[];
      }
    }

    for (const value of Object.values(obj)) {
      if (value && typeof value === "object" && !Array.isArray(value)) {
        const nested = value as Record<string, unknown>;
        for (const nestedValue of Object.values(nested)) {
          if (Array.isArray(nestedValue) && nestedValue.length > 0) {
            logInfo(`${agentName}: Found array in deeply nested object`, {
              arrayLength: nestedValue.length,
            });
            return nestedValue as T[];
          }
        }
      }
    }
  }

  logError(
    `${agentName}: Could not find array in response - check agent output format`,
    new Error("No array found"),
    {
      responseType: typeof parsed,
      responseKeys:
        parsed && typeof parsed === "object"
          ? Object.keys(parsed as object)
          : [],
      preview: JSON.stringify(parsed).slice(0, 1000),
      hint: "Expected top-level array or object with 'analyses', 'candidates', 'stocks', 'results', 'items', or 'data' property",
    },
  );

  return [];
}

export function logInfo(message: string, data?: Record<string, unknown>): void {
  if (process.env.JSON_ONLY_OUTPUT === "1") return;
  console.log(
    JSON.stringify({
      level: "info",
      message,
      ...data,
      timestamp: new Date().toISOString(),
    }),
  );
}

export function logWarn(message: string, data?: Record<string, unknown>): void {
  if (process.env.JSON_ONLY_OUTPUT === "1") return;
  console.warn(
    JSON.stringify({
      level: "warn",
      message,
      ...data,
      timestamp: new Date().toISOString(),
    }),
  );
}

export function logError(
  message: string,
  error: unknown,
  data?: Record<string, unknown>,
): void {
  console.error(
    JSON.stringify({
      level: "error",
      message,
      error: error instanceof Error ? error.message : String(error),
      ...data,
      timestamp: new Date().toISOString(),
    }),
  );
}

export function repairTruncatedJson(text: string): string | null {
  let json = sanitizeJsonText(text);
  if (!json) return null;

  // Count brackets to find imbalance
  let openBraces = 0;
  let openBrackets = 0;
  let inString = false;
  let escaped = false;

  for (let i = 0; i < json.length; i++) {
    const char = json[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === "\\") {
      escaped = true;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;

    if (char === "{") openBraces++;
    else if (char === "}") openBraces--;
    else if (char === "[") openBrackets++;
    else if (char === "]") openBrackets--;
  }

  // If we ended inside a string, close it
  if (inString) {
    json += '"';
  }

  // Close any unclosed brackets/braces
  while (openBraces > 0) {
    json += "}";
    openBraces--;
  }
  while (openBrackets > 0) {
    json += "]";
    openBrackets--;
  }

  // Validate the repair succeeded
  try {
    JSON.parse(json);
    return json;
  } catch {
    logWarn("repairTruncatedJson: Repair produced invalid JSON", {
      originalLength: text.length,
      repairedLength: json.length,
    });
    return null;
  }
}

const CONTEXT_OVERFLOW_PATTERN =
  /maximum context length|context.*too long|token.*limit.*exceeded|Please reduce the length/i;

export function isContextOverflowError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return CONTEXT_OVERFLOW_PATTERN.test(msg);
}

export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(
      () => reject(new Error(`${label} timed out after ${timeoutMs}ms`)),
      timeoutMs,
    );
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timeoutHandle) clearTimeout(timeoutHandle);
  }
}

export async function runWithConcurrency<T>(
  tasks: Array<() => Promise<T>>,
  concurrency: number,
): Promise<T[]> {
  const results: T[] = new Array(tasks.length);
  let currentIndex = 0;

  async function runNext(): Promise<void> {
    while (currentIndex < tasks.length) {
      const index = currentIndex;
      currentIndex++;
      results[index] = await tasks[index]();
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, tasks.length) },
    () => runNext(),
  );

  await Promise.all(workers);
  return results;
}
