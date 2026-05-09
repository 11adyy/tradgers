import type { StructuredOutputMode } from "./base-provider.js";

export function injectSchemaIntoSystemPrompt(
    systemPrompt: string,
    jsonSchema: Record<string, unknown> | undefined,
    mode: StructuredOutputMode,
): string {
    if (!jsonSchema) return systemPrompt;
    if (mode === "json_schema_strict") return systemPrompt;

    const schemaBlock = [
        "",
        "You MUST respond with a single JSON value that conforms to the following JSON Schema.",
        "Do not wrap the JSON in markdown code fences. Do not include commentary or prose before or after the JSON.",
        "",
        "```json",
        JSON.stringify(jsonSchema, null, 2),
        "```",
        "",
    ].join("\n");

    return `${systemPrompt}\n${schemaBlock}`;
}
