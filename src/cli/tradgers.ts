#!/usr/bin/env bun
import "dotenv/config";
import { logError } from "@harness/core/utils.js";
import { runPipelineCli } from "./run-command.js";

runPipelineCli(process.argv.slice(2)).catch((error) => {
  logError("tradgers CLI failed", error);
  process.exit(1);
});
