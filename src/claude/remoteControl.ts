import crypto from "node:crypto";
import { spawn } from "node:child_process";

import type { Logger } from "pino";

import { REMOTE_SESSION_STARTUP_TAIL_LIMIT, REMOTE_URL_PATTERN } from "../config/constants";
import type { Env } from "../config/env";
import {
  findLatestRemoteSessionByProjectId,
  insertRemoteSession,
  updateRemoteSession,
  type RemoteSessionRecord,
} from "../db/queries/remoteSessions";
import type { ProjectRecord } from "../db/queries/projects";
import { UserFacingError } from "../utils/errors";
import {
  isProcessAlive,
  stopProcess,
  streamProcessLines,
  type ManagedChildProcess,
} from "../utils/childProcess";
import { nowIso } from "../utils/time";
import type { AppDatabase } from "../db/client";
import type { ProjectService } from "../projects/projectService";
import { ClaudeAuthService, formatRemoteStartupFailure } from "./claudeAuth";

type ActiveRemoteHandle = {
  child: ManagedChildProcess;
  sessionId: string;
  outputTail: string[];
  cleanupLines: () => void;
};

export type RemoteStatus = {
  remoteState: "inactive" | "active";
  session?: RemoteSessionRecord;
};

export class RemoteControlService {
  private readonly activeProcesses = new Map<string, ActiveRemoteHandle>();

  constructor(
    private readonly db: AppDatabase,
    private readonly env: Env,
    private readonly projectService: ProjectService,
    private readonly claudeAuth: ClaudeAuthService,
    private readonly logger: Logger,
  ) {}

  async reconcileStartupState(): Promise<void> {
    const activeSessions = await this.db.query.remoteSessions.findMany({
      where: (remoteSessions, { inArray }) =>
        inArray(remoteSessions.status, ["starting", "active"]),
    });

    for (const session of activeSessions) {
      await updateRemoteSession(this.db, session.id, {
        status: "stopped",
        endedAt: nowIso(),
      });
      await this.projectService.markRemoteInactive(session.projectId);
    }
  }

  async getStatus(project: ProjectRecord): Promise<RemoteStatus> {
    const session = await findLatestRemoteSessionByProjectId(this.db, project.id);
    if (!session) {
      return { remoteState: "inactive" };
    }

    if (session.status !== "active") {
      return { remoteState: "inactive", session };
    }

    const handle = this.activeProcesses.get(project.id);
    const isHealthy =
      handle?.sessionId === session.id &&
      session.processPid !== null &&
      !!session.connectionUrl &&
      isProcessAlive(session.processPid);

    if (!isHealthy) {
      const reconciled = await updateRemoteSession(this.db, session.id, {
        status: "stopped",
        endedAt: nowIso(),
      });
      await this.projectService.markRemoteInactive(project.id);
      this.activeProcesses.delete(project.id);
      return { remoteState: "inactive", session: reconciled };
    }

    return { remoteState: "active", session };
  }

  async startOrGet(project: ProjectRecord): Promise<RemoteSessionRecord> {
    const status = await this.getStatus(project);
    if (status.remoteState === "active" && status.session) {
      return status.session;
    }

    await this.claudeAuth.ensureClaudeAvailable();
    await this.claudeAuth.ensureClaudeLoggedIn();

    const session = await insertRemoteSession(this.db, {
      id: crypto.randomUUID(),
      projectId: project.id,
      status: "starting",
      startedAt: nowIso(),
      createdAt: nowIso(),
    });

    const child = spawn("claude", ["remote-control", "--name", project.name], {
      cwd: project.localPath,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });

    const handle: ActiveRemoteHandle = {
      child,
      sessionId: session.id,
      outputTail: [],
      cleanupLines: () => undefined,
    };
    this.activeProcesses.set(project.id, handle);

    const completion = this.waitForRemoteUrl(project, session.id, child, handle);
    this.attachLifecycle(project, session.id, handle);

    try {
      const connectionUrl = await completion;
      const updatedSession = await updateRemoteSession(this.db, session.id, {
        status: "active",
        processPid: child.pid ?? null,
        connectionUrl,
      });
      await this.projectService.markRemoteActive(project.id);
      return updatedSession;
    } catch (error) {
      this.activeProcesses.delete(project.id);
      handle.cleanupLines();

      if (child.exitCode === null && !child.killed) {
        await stopProcess(child, this.env.REMOTE_STOP_TIMEOUT_MS);
      }

      await updateRemoteSession(this.db, session.id, {
        status: "failed",
        processPid: child.pid ?? null,
        endedAt: nowIso(),
      });
      await this.projectService.markRemoteInactive(project.id);

      if (error instanceof UserFacingError) {
        throw error;
      }

      throw new UserFacingError(
        "Failed to start Claude Remote Control.",
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  async stop(project: ProjectRecord): Promise<RemoteStatus> {
    const session = await findLatestRemoteSessionByProjectId(this.db, project.id);
    if (!session || session.status !== "active") {
      return { remoteState: "inactive", session };
    }

    const handle = this.activeProcesses.get(project.id);
    if (handle) {
      await stopProcess(handle.child, this.env.REMOTE_STOP_TIMEOUT_MS);
      handle.cleanupLines();
      this.activeProcesses.delete(project.id);
    }

    const updatedSession = await updateRemoteSession(this.db, session.id, {
      status: "stopped",
      endedAt: nowIso(),
    });
    await this.projectService.markRemoteInactive(project.id);

    return { remoteState: "inactive", session: updatedSession };
  }

  private attachLifecycle(
    project: ProjectRecord,
    sessionId: string,
    handle: ActiveRemoteHandle,
  ): void {
    handle.child.once("close", async (exitCode, signal) => {
      handle.cleanupLines();
      this.activeProcesses.delete(project.id);

      const session = await findLatestRemoteSessionByProjectId(this.db, project.id);
      if (!session || session.id !== sessionId) {
        return;
      }

      if (session.status === "stopped") {
        return;
      }

      const nextStatus = exitCode === 0 || signal === "SIGTERM" ? "stopped" : "failed";
      await updateRemoteSession(this.db, sessionId, {
        status: nextStatus,
        endedAt: nowIso(),
      });
      await this.projectService.markRemoteInactive(project.id);

      this.logger.info(
        {
          projectId: project.id,
          sessionId,
          exitCode,
          signal,
        },
        "Claude remote-control process exited",
      );
    });
  }

  private waitForRemoteUrl(
    project: ProjectRecord,
    sessionId: string,
    child: ManagedChildProcess,
    handle: ActiveRemoteHandle,
  ): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      let settled = false;

      const finish = (callback: () => void) => {
        if (settled) {
          return;
        }

        settled = true;
        clearTimeout(timeout);
        callback();
      };

      handle.cleanupLines = streamProcessLines(child, (_source, line) => {
        handle.outputTail.push(line);
        if (handle.outputTail.length > REMOTE_SESSION_STARTUP_TAIL_LIMIT) {
          handle.outputTail.shift();
        }

        const match = line.match(REMOTE_URL_PATTERN);
        if (!match) {
          return;
        }

        finish(() => resolve(match[0]));
      });

      child.once("error", (error) => {
        finish(() =>
          reject(
            new UserFacingError(
              "Claude Remote Control failed to launch.",
              error.message,
            ),
          ),
        );
      });

      child.once("close", () => {
        const outputSnippet = handle.outputTail.join("\n").trim();
        finish(() =>
          reject(
            new UserFacingError(
              formatRemoteStartupFailure(outputSnippet),
              outputSnippet,
            ),
          ),
        );
      });

      const timeout = setTimeout(() => {
        const outputSnippet = handle.outputTail.join("\n").trim();
        void updateRemoteSession(this.db, sessionId, {
          processPid: child.pid ?? null,
        });

        finish(() =>
          reject(
            new UserFacingError(
              outputSnippet
                ? formatRemoteStartupFailure(outputSnippet)
                : `Remote Control did not emit a session URL within ${this.env.REMOTE_URL_TIMEOUT_MS}ms.`,
              outputSnippet,
            ),
          ),
        );
      }, this.env.REMOTE_URL_TIMEOUT_MS);

      this.logger.info(
        { projectId: project.id, sessionId, pid: child.pid },
        "Starting Claude remote-control process",
      );
    });
  }
}
