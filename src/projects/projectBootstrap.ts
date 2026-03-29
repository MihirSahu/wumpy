import path from "node:path";

import type { Logger } from "pino";

import type { Env } from "../config/env";
import type { ProjectRecord } from "../db/queries/projects";
import { UserFacingError, toErrorWithMessage } from "../utils/errors";
import { ensureDirectory, writeTextFile } from "../utils/filesystem";
import { buildClaudeMdTemplate, buildClaudeSettingsTemplate, buildGitignoreTemplate, buildIdeaTemplate, buildReadmeTemplate } from "./templates";
import type { ChannelContext, ProjectService } from "./projectService";
import { GitService } from "../git/gitService";
import { GithubService } from "../github/githubService";

export type BootstrapStepName =
  | "local_folder"
  | "starter_files"
  | "git_init"
  | "initial_commit"
  | "github_repo"
  | "initial_push";

export type BootstrapStep = {
  name: BootstrapStepName;
  ok: boolean;
  detail: string;
};

export type BootstrapResult = {
  ok: boolean;
  project: ProjectRecord;
  steps: BootstrapStep[];
  warning?: string;
};

type BootstrapInput = {
  channel: ChannelContext;
  summary: string;
  idea?: string | null;
  createGithub: boolean;
};

export class ProjectBootstrapService {
  constructor(
    private readonly env: Env,
    private readonly projectService: ProjectService,
    private readonly gitService: GitService,
    private readonly githubService: GithubService,
    private readonly logger: Logger,
  ) {}

  async bootstrap(input: BootstrapInput): Promise<BootstrapResult> {
    let project = await this.projectService.prepareProjectForInitialization(
      input.channel,
      input.summary,
    );

    const steps: BootstrapStep[] = [];

    try {
      await ensureDirectory(project.localPath);
      steps.push({
        name: "local_folder",
        ok: true,
        detail: `Created ${project.localPath}`,
      });

      await this.writeStarterFiles(project, input.channel, input.idea);
      steps.push({
        name: "starter_files",
        ok: true,
        detail: "Created README.md, IDEA.md, .gitignore, CLAUDE.md, and .claude/settings.json",
      });

      await this.gitService.initializeRepository(project.localPath, {
        name: this.env.GIT_COMMIT_NAME,
        email: this.env.GIT_COMMIT_EMAIL,
      });
      steps.push({
        name: "git_init",
        ok: true,
        detail: "Initialized git with main as the default branch",
      });

      await this.gitService.createInitialCommit(project.localPath);
      steps.push({
        name: "initial_commit",
        ok: true,
        detail: "Created the first commit",
      });
    } catch (error) {
      const failure = toErrorWithMessage(error);
      steps.push({
        name: inferFailedStepName(steps),
        ok: false,
        detail: failure.message,
      });
      project = await this.projectService.markError(project.id);
      return {
        ok: false,
        project,
        steps,
        warning:
          error instanceof UserFacingError && error.details
            ? error.details
            : undefined,
      };
    }

    let githubRepoName: string | null | undefined;
    let githubRepoUrl: string | null | undefined;
    let warning: string | undefined;

    if (input.createGithub) {
      try {
        const repository = await this.githubService.createPrivateRepository({
          localPath: project.localPath,
          repoName: project.slug,
          summary: project.summary,
          owner: this.env.GITHUB_OWNER,
        });

        githubRepoName = repository.fullName;
        githubRepoUrl = repository.url;
        steps.push({
          name: "github_repo",
          ok: true,
          detail: `Created ${repository.fullName}`,
        });

        await this.writeReadme(project, input.channel.channelName, githubRepoUrl);
        try {
          await this.gitService.amendLastCommit(project.localPath);
        } catch (error) {
          this.logger.warn(
            { err: toErrorWithMessage(error), projectId: project.id },
            "Failed to amend README with GitHub metadata",
          );
        }

        await this.gitService.pushMain(project.localPath);
        steps.push({
          name: "initial_push",
          ok: true,
          detail: "Pushed main to origin",
        });
      } catch (error) {
        const failure = toErrorWithMessage(error);
        warning = failure.message;
        steps.push({
          name: steps.some((step) => step.name === "github_repo")
            ? "initial_push"
            : "github_repo",
          ok: false,
          detail: failure.message,
        });
      }
    }

    project = await this.projectService.markInitialized(project.id, {
      githubRepoName,
      githubRepoUrl,
    });

    return {
      ok: true,
      project,
      steps,
      warning,
    };
  }

  private async writeStarterFiles(
    project: ProjectRecord,
    channel: ChannelContext,
    idea?: string | null,
  ): Promise<void> {
    await this.writeReadme(project, channel.channelName, project.githubRepoUrl);
    await writeTextFile(
      path.join(project.localPath, "IDEA.md"),
      buildIdeaTemplate({
        projectName: project.name,
        summary: project.summary,
        channelName: channel.channelName,
        createdAt: project.createdAt,
        repoUrl: project.githubRepoUrl,
        idea,
      }),
    );
    await writeTextFile(
      path.join(project.localPath, ".gitignore"),
      buildGitignoreTemplate(),
    );
    await writeTextFile(
      path.join(project.localPath, "CLAUDE.md"),
      buildClaudeMdTemplate(),
    );
    await writeTextFile(
      path.join(project.localPath, ".claude/settings.json"),
      buildClaudeSettingsTemplate(),
    );
  }

  private async writeReadme(
    project: ProjectRecord,
    channelName: string,
    repoUrl?: string | null,
  ): Promise<void> {
    await writeTextFile(
      path.join(project.localPath, "README.md"),
      buildReadmeTemplate({
        projectName: project.name,
        summary: project.summary,
        channelName,
        createdAt: project.createdAt,
        repoUrl,
      }),
    );
  }
}

function inferFailedStepName(steps: BootstrapStep[]): BootstrapStepName {
  if (!steps.some((step) => step.name === "local_folder")) {
    return "local_folder";
  }

  if (!steps.some((step) => step.name === "starter_files")) {
    return "starter_files";
  }

  if (!steps.some((step) => step.name === "git_init")) {
    return "git_init";
  }

  return "initial_commit";
}
