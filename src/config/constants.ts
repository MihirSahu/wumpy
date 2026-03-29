export const PROJECT_STATUS_VALUES = [
  "pending_init",
  "initialized",
  "remote_active",
  "error",
  "archived",
] as const;

export type ProjectStatus = (typeof PROJECT_STATUS_VALUES)[number];

export const REMOTE_SESSION_STATUS_VALUES = [
  "starting",
  "active",
  "stopped",
  "failed",
] as const;

export type RemoteSessionStatus = (typeof REMOTE_SESSION_STATUS_VALUES)[number];

export const COMMAND_NAMES = {
  init: "init",
  remote: "remote",
  status: "status",
  stopRemote: "stop-remote",
} as const;

export const REMOTE_URL_PATTERN = /https?:\/\/[^\s]+/i;
export const MAX_SUMMARY_LENGTH = 200;
export const DEFAULT_REMOTE_TIMEOUT_MS = 20_000;
export const DEFAULT_REMOTE_STOP_TIMEOUT_MS = 5_000;
export const INITIAL_COMMIT_MESSAGE = "Initial commit";
export const REMOTE_SESSION_STARTUP_TAIL_LIMIT = 20;
