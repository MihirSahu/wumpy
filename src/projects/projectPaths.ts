import path from "node:path";

export function getPendingProjectPath(
  workspacesRoot: string,
  channelId: string,
): string {
  return path.join(workspacesRoot, `.pending-${channelId}`);
}

export function getProjectPath(workspacesRoot: string, slug: string): string {
  return path.join(workspacesRoot, slug);
}

export function isPendingProjectPath(localPath: string, channelId: string): boolean {
  return localPath.endsWith(`.pending-${channelId}`);
}
