import * as fs from "fs";
import * as path from "path";
import {
  executeOrders,
  getCredentialsForModel,
} from "@harness/core/order-executor.js";
import { parseConstructorResult } from "@harness/agents/constructor-agent.js";
import {
  PROVIDER_DEFAULT_MODELS,
  findModelIdByPathSegment,
  type ProviderId,
} from "@harness/model-registry.js";

function inferModelFromFilePath(filePath: string): string {
  const parentDir = path.basename(path.dirname(filePath));
  const grandparentDir = path.basename(path.dirname(path.dirname(filePath)));

  // Expected layout written by the pipeline: results/<providerId>/<modelSegment>/<file>.json
  if (grandparentDir && grandparentDir in PROVIDER_DEFAULT_MODELS && parentDir) {
    const providerId = grandparentDir as ProviderId;
    const resolved = findModelIdByPathSegment(providerId, parentDir);
    if (resolved) {
      return resolved;
    }
    // Unknown segment under a known provider — fall through to IROK_MODEL so the
    // user gets a clear error instead of a silently wrong model id.
  }

  const envModel = process.env.IROK_MODEL?.trim();
  if (envModel) {
    return envModel;
  }

  throw new Error(
    "Cannot infer execution model context from orders file path. " +
      "Use a path like results/<provider>/<model>/<file>.json or set IROK_MODEL.",
  );
}

export interface ExecuteCommandOptions {
  filePath: string;
  isLive: boolean;
  force?: boolean;
}

export async function runExecuteCommand(
  options: ExecuteCommandOptions,
): Promise<void> {
  const { filePath, isLive, force = false } = options;
  const dryRun = !isLive;
  const resolvedPath = path.resolve(filePath);

  if (!fs.existsSync(resolvedPath)) {
    throw new Error(`Orders file not found: ${resolvedPath}`);
  }

  const fileContent = fs.readFileSync(resolvedPath, "utf-8");
  const constructorResult = parseConstructorResult(fileContent);
  const model = inferModelFromFilePath(resolvedPath);
  const resultsDir = path.dirname(resolvedPath);

  console.log("\n=== Order Execution ===\n");
  console.log(`Orders file: ${resolvedPath}`);
  console.log(`Model context: ${model}`);
  console.log(`Mode: ${dryRun ? "DRY RUN" : "LIVE EXECUTION"}`);

  const credentials = getCredentialsForModel(model);
  console.log(
    `Alpaca Account: ${credentials.baseUrl.includes("paper") ? "PAPER" : "LIVE"}`,
  );

  console.log(`\nConstruction ID: ${constructorResult.construction_id}`);
  console.log(`Timestamp: ${constructorResult.constructor_timestamp}`);
  console.log(`Orders: ${constructorResult.trade_orders?.length || 0}`);
  console.log(`Ready: ${constructorResult.ready_for_execution}`);

  if (!constructorResult.trade_orders?.length) {
    console.log("\nNo trade orders to execute.");
    return;
  }

  if (!dryRun) {
    if (constructorResult.ready_for_execution !== true) {
      if (!force) {
        throw new Error(
          "Refusing to run --live: constructor result has ready_for_execution !== true. " +
            "Re-run the constructor or pass --force to override (not recommended).",
        );
      }
      console.log(
        "\nWARNING: ready_for_execution is not true; proceeding because --force was passed.",
      );
    }
    console.log("\nWARNING: This will place REAL orders.");
    console.log("Press Ctrl+C within 5 seconds to cancel...\n");
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }

  const summary = await executeOrders(credentials, constructorResult, {
    model,
    dryRun,
    resultsDir,
  });

  console.log("\n=== Execution Summary ===\n");
  console.log(`Successful: ${summary.successful}`);
  console.log(`Failed: ${summary.failed}`);

  if (summary.failed > 0) {
    console.log("\nFailed Orders:");
    for (const result of summary.results.filter((entry) => !entry.success)) {
      console.log(`  - ${result.order.side} ${result.order.ticker}: ${result.error}`);
    }
  }

  if (dryRun) {
    console.log("\nDry run complete. Use --live to execute orders.");
  }
}
