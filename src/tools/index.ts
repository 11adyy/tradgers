/**
 * @fileoverview Inline tools barrel.
 * Exposes the registry, types, definitions, and a default factory that
 * registers every tool for agent consumption.
 */

export * from "./types";
export * from "./batch";
export { InlineToolRegistry } from "./registry";
export * from "./definitions";

import { InlineToolRegistry } from "./registry";
import { ALL_TOOLS } from "./definitions";

export function createDefaultRegistry(): InlineToolRegistry {
  const registry = new InlineToolRegistry();
  registry.registerMany(ALL_TOOLS);
  return registry;
}
