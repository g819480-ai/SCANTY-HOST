export const BOT_CONNECTION_STATUSES = [
  "connected",
  "disconnected",
  "logged_out",
  "reconnecting",
  "runtime_error",
  "worker_unavailable",
  "session_invalid",
  "unknown",
] as const;

export type BotConnectionStatus = (typeof BOT_CONNECTION_STATUSES)[number];

const asLower = (value: unknown) => String(value ?? "").trim().toLowerCase();

export function normalizeBotConnectionStatus(value: unknown): BotConnectionStatus {
  const status = asLower(value).replace(/[ -]+/g, "_");

  if (["connected", "open", "online", "running", "ready"].includes(status)) return "connected";
  if (["logged_out", "logout", "loggedout", "unauthorized", "logged_out_session"].includes(status)) return "logged_out";
  if (["reconnecting", "connecting", "starting"].includes(status)) return "reconnecting";
  if (["session_invalid", "invalid_session", "bad_session"].includes(status)) return "session_invalid";
  if (["runtime_error", "error", "crashed", "crash", "failed"].includes(status)) return "runtime_error";
  if (["disconnected", "closed", "offline", "stopped"].includes(status)) return "disconnected";
  if (["worker_unavailable", "worker_offline", "worker_stale"].includes(status)) return "worker_unavailable";

  return "unknown";
}

export function displayConnectionStatus(status: string) {
  return status.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function toDateOrNull(value: unknown): Date | null {
  if (value instanceof Date) return value;
  if (typeof value !== "string" && typeof value !== "number") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
