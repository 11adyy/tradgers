/**
 * @fileoverview Logger utility.
 * Provides structured logging with service context and log levels.
 * Used throughout the application for consistent logging.
 */

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogContext {
  service?: string;
  symbol?: string;
  [key: string]: unknown;
}

export interface LogEntry {
  level: LogLevel;
  message: string;
  timestamp: string;
  context?: LogContext;
  error?: Error;
}

interface LoggerConfig {
  level: LogLevel;
  serviceName: string;
}

const LOG_LEVELS: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

function formatLogEntry(entry: LogEntry): string {
  const parts: string[] = [
    `[${entry.timestamp}]`,
    `[${entry.level.toUpperCase()}]`,
  ];

  if (entry.context?.service) {
    parts.push(`[${entry.context.service}]`);
  }

  parts.push(entry.message);

  if (entry.context) {
    const contextWithoutService = { ...entry.context };
    delete contextWithoutService.service;
    if (Object.keys(contextWithoutService).length > 0) {
      parts.push(JSON.stringify(contextWithoutService));
    }
  }

  return parts.join(" ");
}

class Logger {
  private config: LoggerConfig;

  constructor(config: Partial<LoggerConfig> = {}) {
    this.config = {
      level: config.level ?? "info",
      serviceName: config.serviceName ?? "parzival",
    };
  }

  private shouldLog(level: LogLevel): boolean {
    return LOG_LEVELS[level] >= LOG_LEVELS[this.config.level];
  }

  private log(
    level: LogLevel,
    message: string,
    context?: LogContext,
    error?: Error
  ): void {
    if (!this.shouldLog(level)) return;

    const entry: LogEntry = {
      level,
      message,
      timestamp: new Date().toISOString(),
      context: { service: this.config.serviceName, ...context },
      error,
    };

    const formatted = formatLogEntry(entry);

    switch (level) {
      case "error":
        process.stderr.write(formatted + "\n");
        if (error?.stack) {
          process.stderr.write(error.stack + "\n");
        }
        break;
      case "warn":
        process.stderr.write(formatted + "\n");
        break;
      default:
        process.stdout.write(formatted + "\n");
    }
  }

  debug(message: string, context?: LogContext): void {
    this.log("debug", message, context);
  }

  info(message: string, context?: LogContext): void {
    this.log("info", message, context);
  }

  warn(message: string, context?: LogContext): void {
    this.log("warn", message, context);
  }

  error(message: string, error?: Error | unknown, context?: LogContext): void {
    const errorObj = error instanceof Error ? error : undefined;
    const errorMessage = error instanceof Error ? error.message : String(error);
    this.log("error", `${message}: ${errorMessage}`, context, errorObj);
  }

  child(context: LogContext): Logger {
    const childLogger = new Logger({
      level: this.config.level,
      serviceName: context.service ?? this.config.serviceName,
    });
    return childLogger;
  }
}

export const logger = new Logger();

export function createServiceLogger(serviceName: string): Logger {
  return logger.child({ service: serviceName });
}
