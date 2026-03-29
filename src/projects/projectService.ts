import crypto from "node:crypto";

import type { AppDatabase } from "../db/client";
import {
  findProjectByChannelId,
  insertProject,
  isSlugTaken,
  updateProject,
  type ProjectRecord,
} from "../db/queries/projects";
import { pathExists } from "../utils/filesystem";
import { nowIso } from "../utils/time";
import { getPendingProjectPath, getProjectPath, isPendingProjectPath } from "./projectPaths";

export type ChannelContext = {
  guildId: string;
  channelId: string;
  channelName: string;
};

export class ProjectService {
  constructor(
    private readonly db: AppDatabase,
    private readonly workspacesRoot: string,
  ) {}

  async getByChannelId(channelId: string): Promise<ProjectRecord | undefined> {
    return findProjectByChannelId(this.db, channelId);
  }

  async ensurePendingProject(context: ChannelContext): Promise<ProjectRecord> {
    const existing = await findProjectByChannelId(this.db, context.channelId);
    if (existing) {
      return existing;
    }

    const now = nowIso();
    return insertProject(this.db, {
      id: crypto.randomUUID(),
      discordGuildId: context.guildId,
      discordChannelId: context.channelId,
      name: formatProjectName(context.channelName),
      slug: `pending-${context.channelId}`,
      summary: `Pending initialization for Discord channel #${context.channelName}`,
      localPath: getPendingProjectPath(this.workspacesRoot, context.channelId),
      isInitialized: false,
      status: "pending_init",
      isPrivateRepo: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  async prepareProjectForInitialization(
    context: ChannelContext,
    summary: string,
  ): Promise<ProjectRecord> {
    const existing = await this.ensurePendingProject(context);
    const existingPathAvailable =
      !isPendingProjectPath(existing.localPath, context.channelId) &&
      (await pathExists(existing.localPath));

    const shouldReuseExistingWorkspace =
      existing.status === "error" && existingPathAvailable;

    const slug = shouldReuseExistingWorkspace
      ? existing.slug
      : await this.generateUniqueSlug(summary, existing.id);

    const localPath = shouldReuseExistingWorkspace
      ? existing.localPath
      : getProjectPath(this.workspacesRoot, slug);

    return updateProject(this.db, existing.id, {
      name: formatProjectName(context.channelName),
      slug,
      summary: summary.trim(),
      localPath,
      status: "pending_init",
      updatedAt: nowIso(),
    });
  }

  async markInitialized(
    projectId: string,
    values?: {
      githubRepoName?: string | null;
      githubRepoUrl?: string | null;
    },
  ): Promise<ProjectRecord> {
    return updateProject(this.db, projectId, {
      isInitialized: true,
      status: "initialized",
      githubRepoName: values?.githubRepoName,
      githubRepoUrl: values?.githubRepoUrl,
      updatedAt: nowIso(),
    });
  }

  async markRemoteActive(projectId: string): Promise<ProjectRecord> {
    return updateProject(this.db, projectId, {
      status: "remote_active",
      updatedAt: nowIso(),
    });
  }

  async markError(projectId: string): Promise<ProjectRecord> {
    return updateProject(this.db, projectId, {
      status: "error",
      updatedAt: nowIso(),
    });
  }

  async markRemoteInactive(projectId: string): Promise<ProjectRecord> {
    return updateProject(this.db, projectId, {
      status: "initialized",
      updatedAt: nowIso(),
    });
  }

  private async generateUniqueSlug(
    summary: string,
    excludeProjectId?: string,
  ): Promise<string> {
    const baseSlug = createSlug(summary);

    let attempt = 1;
    while (true) {
      const suffix = attempt === 1 ? "" : `-${attempt}`;
      const maxBaseLength = 50 - suffix.length;
      const candidate = `${baseSlug.slice(0, maxBaseLength)}${suffix}`;
      const candidatePath = getProjectPath(this.workspacesRoot, candidate);
      const taken =
        (await isSlugTaken(this.db, candidate, excludeProjectId)) ||
        (await pathExists(candidatePath));

      if (!taken) {
        return candidate;
      }

      attempt += 1;
    }
  }
}

export function createSlug(summary: string): string {
  const normalized = summary
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50);

  return normalized || "project";
}

export function formatProjectName(channelName: string): string {
  return channelName
    .split(/[-_]+/)
    .filter(Boolean)
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
    .join(" ");
}
