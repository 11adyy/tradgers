import * as path from "path";
import { createProviderFromModel } from "@harness/factory.js";
import { modelIdToPathSegment } from "@harness/model-registry.js";
import { logInfo } from "@harness/core/utils.js";
import { runExecuteCommand } from "./execute-command.js";

type ParsedArgs = Record<string, string | boolean>;

type Command = "run" | "execute" | "help";

const COMMANDS = new Set<Command>(["run", "execute", "help"]);

function parseArgs(argv: string[]): {
  command: Command;
  args: ParsedArgs;
  positionals: string[];
} {
  if (argv.length === 0) {
    return { command: "help", args: {}, positionals: [] };
  }

  const commandToken = argv[0];
  if (!COMMANDS.has(commandToken as Command)) {
    throw new Error(`Unknown command '${commandToken}'. Run 'tradgers help' for usage.`);
  }

  const command = commandToken as Command;
  const parsed: ParsedArgs = {};
  const positionals: string[] = [];

  for (let i = 1; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith("--")) {
      const trimmed = token.slice(2);
      if (trimmed.includes("=")) {
        const [key, value] = trimmed.split("=", 2);
        if (value === "") {
          throw new Error(`--${key} requires a value.`);
        }
        parsed[key] = value ?? true;
      } else {
        const next = argv[i + 1];
        if (next && !next.startsWith("-")) {
          parsed[trimmed] = next;
          i++;
        } else {
          parsed[trimmed] = true;
        }
      }
      continue;
    }
    positionals.push(token);
  }

  return { command, args: parsed, positionals };
}

function printHelp(): void {
  console.log(`
tradgers CLI

Usage:
  tradgers run --model <model-id>
  tradgers execute <orders-file.json> [--live] [--force]
  tradgers help

Examples:
  tradgers run --model gpt-5.2
  tradgers execute ./results/openai/gpt-5.2/portfolio-construction-2026-04-16T07-00-00.json
  tradgers execute ./results/openai/gpt-5.2/portfolio-construction-2026-04-16T07-00-00.json --live
  tradgers execute ./results/openai/gpt-5.2/portfolio-construction-2026-04-16T07-00-00.json --live --force
`);
}

function assertAllowedFlags(args: ParsedArgs, allowed: string[]): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(args)) {
    if (!allowedSet.has(key)) {
      throw new Error(`Unknown flag '--${key}'. Run 'tradgers help' for usage.`);
    }
  }
}

function parseModelArg(args: ParsedArgs): string {
  const model = args.model;
  if (typeof model !== "string" || model.trim() === "") {
    throw new Error(
      "Missing required '--model <model-id>' for run command.",
    );
  }
  return model.trim();
}

async function runCommand(args: ParsedArgs, positionals: string[]): Promise<void> {
  if (positionals.length > 0) {
    throw new Error("Run command does not accept positional arguments.");
  }
  assertAllowedFlags(args, ["model"]);

  const modelId = parseModelArg(args);
  const providerResult = await createProviderFromModel(modelId);
  const { TradingPipeline } = await import(
    "@harness/pipeline/trading-pipeline.js"
  );

  const pipelineDryRun = process.env.DRY_RUN !== "false";
  const modelSegment = modelIdToPathSegment(providerResult.modelId);
  const resultsDir =
    process.env.RESULTS_DIR ||
    path.join(
      process.cwd(),
      "results",
      providerResult.providerId,
      modelSegment,
    );
  const promptsDir =
    process.env.PROMPTS_DIR || path.join(process.cwd(), "src", "harness", "prompts");

  logInfo("Pipeline execution mode", {
    mode: pipelineDryRun ? "DRY_RUN" : "LIVE",
  });

  logInfo("Starting inline-tools trading pipeline", {
    provider: providerResult.providerId,
    model: providerResult.modelId,
    pipelineDryRun,
  });

  const pipeline = new TradingPipeline(providerResult.provider, {
    promptsDir,
    resultsDir,
    dryRun: pipelineDryRun,
  });

  const result = await pipeline.run();
  if (!result.success) {
    throw new Error(result.error || "Pipeline failed");
  }

  logInfo("Pipeline completed successfully", {
    provider: providerResult.providerId,
    model: providerResult.modelId,
    resultsDir,
    note: "No ingestion or order execution is performed by this runner.",
  });
}

async function executeCommand(
  args: ParsedArgs,
  positionals: string[],
): Promise<void> {
  assertAllowedFlags(args, ["live", "force"]);
  if (positionals.length !== 1) {
    throw new Error(
      "Usage: tradgers execute <orders-file.json> [--live] [--force]",
    );
  }

  const filePath = positionals[0];
  const isLive = args.live === true;
  const force = args.force === true;
  if (force && !isLive) {
    throw new Error("--force only applies with --live.");
  }
  await runExecuteCommand({ filePath, isLive, force });
}

export async function runPipelineCli(argv: string[]): Promise<void> {
  const { command, args, positionals } = parseArgs(argv);
  if (command === "help") {
    printHelp();
    return;
  }
  if (command === "run") {
    await runCommand(args, positionals);
    return;
  }
  await executeCommand(args, positionals);
}
