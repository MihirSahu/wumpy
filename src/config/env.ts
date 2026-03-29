import "dotenv/config";

import path from "node:path";
import { z } from "zod";

import {
  DEFAULT_REMOTE_STOP_TIMEOUT_MS,
  DEFAULT_REMOTE_TIMEOUT_MS,
} from "./constants";

const booleanLike = z
  .string()
  .optional()
  .transform((value) => {
    if (value === undefined || value === "") {
      return undefined;
    }

    return ["1", "true", "yes", "on"].includes(value.toLowerCase());
  });

const commaSeparatedIds = z
  .string()
  .optional()
  .transform((value) =>
    value
      ? value
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
      : [],
  );

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.string().default("info"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATA_DIR: z.string().default("/data"),
  DATABASE_PATH: z.string().default("/data/app.db"),
  WORKSPACES_ROOT: z.string().default("/workspaces"),
  DISCORD_TOKEN: z.string().min(1),
  DISCORD_APPLICATION_ID: z.string().min(1),
  DISCORD_GUILD_ID: z.string().optional(),
  DISCORD_PROJECT_CATEGORY_IDS: commaSeparatedIds,
  AUTO_REGISTER_COMMANDS: booleanLike.default(true),
  GITHUB_OWNER: z.string().optional(),
  GIT_COMMIT_NAME: z.string().default("Discord Claude Launcher"),
  GIT_COMMIT_EMAIL: z
    .string()
    .default("discord-claude-launcher@local")
    .refine((value) => value.includes("@"), {
      message: "GIT_COMMIT_EMAIL must look like an email address.",
    }),
  REMOTE_URL_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(DEFAULT_REMOTE_TIMEOUT_MS),
  REMOTE_STOP_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(DEFAULT_REMOTE_STOP_TIMEOUT_MS),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);

  if (!parsed.success) {
    const message = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");

    throw new Error(`Invalid environment: ${message}`);
  }

  return {
    ...parsed.data,
    DATA_DIR: path.resolve(parsed.data.DATA_DIR),
    DATABASE_PATH: path.resolve(parsed.data.DATABASE_PATH),
    WORKSPACES_ROOT: path.resolve(parsed.data.WORKSPACES_ROOT),
  };
}
