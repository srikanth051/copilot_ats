type LogLevel = "info" | "warn" | "error";

const SECRET_KEY_PATTERN = /(authorization|token|password|secret|api[_-]?key|cookie)/i;

function redact(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(redact);
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
        key,
        SECRET_KEY_PATTERN.test(key) ? "[REDACTED]" : redact(entry)
      ])
    );
  }
  return value;
}

function write(level: LogLevel, event: string, metadata: Record<string, unknown>): void {
  const safeMetadata = redact(metadata) as Record<string, unknown>;
  const line = JSON.stringify({
    level,
    event,
    at: new Date().toISOString(),
    service: "ats-copilot",
    ...safeMetadata
  });

  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.info(line);
  }
}

export const logger = {
  info: (event: string, metadata: Record<string, unknown> = {}) => write("info", event, metadata),
  warn: (event: string, metadata: Record<string, unknown> = {}) => write("warn", event, metadata),
  error: (event: string, metadata: Record<string, unknown> = {}) => write("error", event, metadata)
};
