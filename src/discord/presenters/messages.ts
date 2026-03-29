import type { BootstrapResult, BootstrapStep } from "../../projects/projectBootstrap";
import type { ProjectRecord } from "../../db/queries/projects";
import type { RemoteSessionRecord } from "../../db/queries/remoteSessions";

export function formatInitResult(result: BootstrapResult): string {
  const lines = [
    `**Project:** ${result.project.name}`,
    `**Repo slug:** \`${result.project.slug}\``,
    `**Local path:** \`${result.project.localPath}\``,
    `**GitHub repo:** ${result.project.githubRepoUrl ?? "Not created"}`,
    "",
    "**Setup steps**",
    ...result.steps.map(formatBootstrapStep),
  ];

  if (result.warning) {
    lines.push("", `**Warning:** ${result.warning}`);
  }

  if (result.ok) {
    lines.push("", "Next: run `/remote` to start or return the Claude Remote Control session.");
  }

  return lines.join("\n");
}

export function formatStatusMessage(
  project: ProjectRecord,
  session?: RemoteSessionRecord,
): string {
  return [
    `**Project:** ${project.name}`,
    `**Initialized:** ${project.isInitialized ? "yes" : "no"}`,
    `**Status:** ${project.status}`,
    `**Local path:** \`${project.localPath}\``,
    `**GitHub repo:** ${project.githubRepoUrl ?? "Not created"}`,
    `**Remote state:** ${session?.status ?? "inactive"}`,
    `**Remote URL:** ${session?.connectionUrl ?? "Not active"}`,
    `**Last updated:** ${project.updatedAt}`,
  ].join("\n");
}

export function formatRemoteMessage(
  project: ProjectRecord,
  session: RemoteSessionRecord,
): string {
  return [
    `**Project:** ${project.name}`,
    `**Remote status:** ${session.status}`,
    `**Session URL:** ${session.connectionUrl ?? "Unavailable"}`,
    `**Local path:** \`${project.localPath}\``,
    `**GitHub repo:** ${project.githubRepoUrl ?? "Not created"}`,
    `**Started:** ${session.startedAt}`,
  ].join("\n");
}

export function formatStopRemoteMessage(
  project: ProjectRecord,
  session?: RemoteSessionRecord,
): string {
  return [
    `**Project:** ${project.name}`,
    `**Remote state:** ${session?.status ?? "inactive"}`,
    `**Stopped at:** ${session?.endedAt ?? new Date().toISOString()}`,
  ].join("\n");
}

export function formatOnboardingMessage(channelName: string): string {
  return [
    `Project channel \`#${channelName}\` is ready for initialization.`,
    "Run `/init summary:<one-line summary>` when you want to create the local repo, starter files, and optional GitHub repo.",
  ].join("\n");
}

function formatBootstrapStep(step: BootstrapStep): string {
  return `- ${step.name}: ${step.ok ? "ok" : "failed"}${step.detail ? ` (${step.detail})` : ""}`;
}
