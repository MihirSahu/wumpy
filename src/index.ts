import { loadEnv } from "./config/env";
import { ClaudeAuthService } from "./claude/claudeAuth";
import { RemoteControlService } from "./claude/remoteControl";
import { createDatabase } from "./db/client";
import { runMigrations } from "./db/migrate";
import { startDiscordClient } from "./discord/client";
import { GitService } from "./git/gitService";
import { GithubService } from "./github/githubService";
import { ProjectBootstrapService } from "./projects/projectBootstrap";
import { ProjectService } from "./projects/projectService";
import { startHttpServer } from "./http/server";
import { ensureDirectory } from "./utils/filesystem";
import { createLogger } from "./utils/logger";
import { toErrorWithMessage } from "./utils/errors";

void main();

async function main(): Promise<void> {
  const env = loadEnv();
  const logger = createLogger(env.LOG_LEVEL);

  await ensureDirectory(env.DATA_DIR);
  await ensureDirectory(env.WORKSPACES_ROOT);

  const { sqlite, db } = createDatabase(env.DATABASE_PATH);
  runMigrations(db);

  const projectService = new ProjectService(db, env.WORKSPACES_ROOT);
  const gitService = new GitService();
  const githubService = new GithubService();
  const claudeAuth = new ClaudeAuthService();
  const remoteControl = new RemoteControlService(
    db,
    env,
    projectService,
    claudeAuth,
    logger,
  );
  const projectBootstrap = new ProjectBootstrapService(
    env,
    projectService,
    gitService,
    githubService,
    logger,
  );

  await gitService.ensureAvailable();
  await remoteControl.reconcileStartupState();

  try {
    await githubService.ensureAvailable();
  } catch (error) {
    logger.warn({ err: toErrorWithMessage(error) }, "GitHub CLI not ready at startup");
  }

  try {
    await claudeAuth.ensureClaudeAvailable();
  } catch (error) {
    logger.warn({ err: toErrorWithMessage(error) }, "Claude CLI not ready at startup");
  }

  const httpServer = await startHttpServer(env, logger);
  const discordClient = await startDiscordClient({
    env,
    logger,
    projectService,
    projectBootstrap,
    remoteControl,
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Shutting down");
    await httpServer.close();
    discordClient.destroy();
    sqlite.close();
    process.exit(0);
  };

  process.on("SIGINT", () => {
    void shutdown("SIGINT");
  });

  process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
}
