/**
 * @fileoverview Tool registry types.
 * Defines the inline tool contract used by the agent harness.
 * Matches the shape of `@modelcontextprotocol/sdk`'s Client so that
 * providers using `listTools()` / `callTool()` can swap from MCP HTTP
 * to in-process execution without changing their call sites.
 */

import type { ZodTypeAny } from "zod";

export interface ToolContent {
  type: "text";
  text: string;
}

export interface ToolCallResult {
  content: ToolContent[];
  isError?: boolean;
}

export interface ToolDescriptor {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface ListToolsResult {
  tools: ToolDescriptor[];
}

export interface CallToolRequest {
  name: string;
  arguments?: Record<string, unknown>;
}

export interface ToolDefinition<TInput = unknown, TOutput = unknown> {
  name: string;
  title: string;
  description: string;
  schema: ZodTypeAny;
  handler: (input: TInput) => Promise<TOutput>;
}

export interface ToolRegistry {
  listTools(): Promise<ListToolsResult>;
  callTool(request: CallToolRequest): Promise<ToolCallResult>;
  has(name: string): boolean;
  names(): string[];
}
