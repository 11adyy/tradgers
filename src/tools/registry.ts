/**
 * @fileoverview Inline tool registry.
 * Implements the MCP Client surface (listTools/callTool) against in-process
 * Zod-validated handlers. Replaces the HTTP MCP boundary.
 */

import { zodToJsonSchema } from "zod-to-json-schema";
import type {
  CallToolRequest,
  ListToolsResult,
  ToolCallResult,
  ToolDefinition,
  ToolDescriptor,
  ToolRegistry,
} from "./types";

function toText(data: unknown): ToolCallResult {
  return {
    content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
  };
}

function toError(message: string): ToolCallResult {
  return {
    content: [{ type: "text", text: message }],
    isError: true,
  };
}

export class InlineToolRegistry implements ToolRegistry {
  private readonly tools = new Map<string, ToolDefinition<unknown, unknown>>();

  private readonly descriptorCache = new Map<string, ToolDescriptor>();

  register<TInput, TOutput>(def: ToolDefinition<TInput, TOutput>): this {
    if (this.tools.has(def.name)) {
      throw new Error(`Tool already registered: ${def.name}`);
    }
    this.tools.set(
      def.name,
      def as unknown as ToolDefinition<unknown, unknown>
    );
    return this;
  }

  registerMany(
    defs: ReadonlyArray<ToolDefinition<unknown, unknown>>
  ): this {
    for (const def of defs) this.register(def);
    return this;
  }

  has(name: string): boolean {
    return this.tools.has(name);
  }

  names(): string[] {
    return Array.from(this.tools.keys());
  }

  async listTools(): Promise<ListToolsResult> {
    const tools = Array.from(this.tools.values()).map((def) =>
      this.describe(def)
    );
    return { tools };
  }

  async callTool(request: CallToolRequest): Promise<ToolCallResult> {
    const def = this.tools.get(request.name);
    if (!def) {
      return toError(`Unknown tool: ${request.name}`);
    }

    const parse = def.schema.safeParse(request.arguments ?? {});
    if (!parse.success) {
      return toError(
        `Invalid arguments for ${request.name}: ${parse.error.message}`
      );
    }

    try {
      const output = await def.handler(parse.data);
      return toText(output);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return toError(`${request.name} failed: ${message}`);
    }
  }

  private describe(def: ToolDefinition<unknown, unknown>): ToolDescriptor {
    const cached = this.descriptorCache.get(def.name);
    if (cached) return cached;

    const schema = zodToJsonSchema(def.schema, {
      target: "jsonSchema7",
      $refStrategy: "none",
    }) as Record<string, unknown>;
    const { $schema, ...schemaWithoutMeta } = schema;

    const descriptor: ToolDescriptor = {
      name: def.name,
      description: def.description,
      inputSchema: schemaWithoutMeta,
    };
    this.descriptorCache.set(def.name, descriptor);
    return descriptor;
  }
}
