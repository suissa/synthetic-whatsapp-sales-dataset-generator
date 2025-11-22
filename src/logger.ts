// src/logger.ts
type ConsoleMethod = "log" | "warn" | "error";

type LogLevel = "task" | "info" | "success" | "warn" | "error";

const ANSI_RESET = "\x1b[0m";

const LEVEL_STYLE: Record<
  LogLevel,
  { emoji: string; label: string; color: string; consoleMethod: ConsoleMethod }
> = {
  task: {
    emoji: "🧠",
    label: "PASSO",
    color: "\x1b[38;5;63m",
    consoleMethod: "log",
  },
  info: {
    emoji: "💡",
    label: "INFO",
    color: "\x1b[36m",
    consoleMethod: "log",
  },
  success: {
    emoji: "✅",
    label: "OK",
    color: "\x1b[32m",
    consoleMethod: "log",
  },
  warn: {
    emoji: "⚠️",
    label: "ALERTA",
    color: "\x1b[33m",
    consoleMethod: "warn",
  },
  error: {
    emoji: "🔥",
    label: "ERRO",
    color: "\x1b[31m",
    consoleMethod: "error",
  },
};

export interface LogOptions {
  scope?: string;
  meta?: Record<string, unknown>;
  durationMs?: number;
}

type LogMethod = (message: string, options?: LogOptions) => void;

function formatMeta(meta?: Record<string, unknown>): string {
  if (!meta || Object.keys(meta).length === 0) {
    return "";
  }

  const serialized = JSON.stringify(meta, null, 2)
    .split("\n")
    .map((line) => `   ↳ ${line}`)
    .join("\n");

  return `\n${serialized}`;
}

function formatScope(scope?: string): string {
  return scope ? `· ${scope.toUpperCase()}` : "";
}

export function EmojiLog(level: LogLevel) {
  return function (
    _: unknown,
    __: string,
    descriptor: TypedPropertyDescriptor<LogMethod>,
  ) {
    descriptor.value = function (message: string, options: LogOptions = {}) {
      const { scope, durationMs, meta } = options;
      const style = LEVEL_STYLE[level];
      const timestamp = new Date().toISOString();
      const duration =
        typeof durationMs === "number"
          ? ` · ${durationMs.toFixed(0)}ms`
          : "";
      const header = `${style.color}${style.emoji}  [${style.label}${formatScope(scope)}]`;
      const tail = `${duration} · ${timestamp}${ANSI_RESET}`;
      const formatted = `${header} ${message}${tail}${formatMeta(meta)}`;
      (console as Console)[style.consoleMethod](formatted);
    };
    return descriptor;
  };
}

export async function withLoggedStep<T>(
  step: string,
  action: () => Promise<T>,
  options?: Omit<LogOptions, "durationMs">,
): Promise<T> {
  const start = Date.now();
  logger.task(step, options);
  try {
    const result = await action();
    logger.success(step, {
      ...options,
      durationMs: Date.now() - start,
    });
    return result;
  } catch (error) {
    logger.error(`${step} falhou`, {
      ...options,
      durationMs: Date.now() - start,
      meta: {
        ...(options?.meta ?? {}),
        error: error instanceof Error ? error.message : String(error),
      },
    });
    throw error;
  }
}

class EmojiLogger {
  @EmojiLog("task")
  task(_: string, __?: LogOptions): void {
    /* decorator assume output */
  }

  @EmojiLog("info")
  info(_: string, __?: LogOptions): void {
    /* decorator assume output */
  }

  @EmojiLog("success")
  success(_: string, __?: LogOptions): void {
    /* decorator assume output */
  }

  @EmojiLog("warn")
  warn(_: string, __?: LogOptions): void {
    /* decorator assume output */
  }

  @EmojiLog("error")
  error(_: string, __?: LogOptions): void {
    /* decorator assume output */
  }
}

export const logger = new EmojiLogger();

