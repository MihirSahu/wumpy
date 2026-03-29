import os from "node:os";
import path from "node:path";

import { UserFacingError } from "../utils/errors";
import { pathExists } from "../utils/filesystem";
import { runCommand } from "../utils/childProcess";

export class ClaudeAuthService {
  async ensureClaudeAvailable(): Promise<void> {
    const result = await runCommand("claude", ["--version"]);
    if (!result.ok) {
      throw new UserFacingError(
        "Claude Code CLI is not available in the container.",
        result.stderr.trim() || result.stdout.trim(),
      );
    }
  }

  async ensureClaudeLoggedIn(): Promise<void> {
    const homeDirectory = os.homedir();
    const hasClaudeJson = await pathExists(path.join(homeDirectory, ".claude.json"));
    const hasClaudeDirectory = await pathExists(path.join(homeDirectory, ".claude"));

    if (!hasClaudeJson && !hasClaudeDirectory) {
      throw new UserFacingError(
        "Claude Code is not logged in inside the container. Run `claude auth login` first.",
      );
    }
  }
}

export function formatRemoteStartupFailure(outputSnippet: string): string {
  const normalized = outputSnippet.toLowerCase();

  if (normalized.includes("auth") || normalized.includes("login")) {
    return "Claude Code is not logged in inside the container. Run `claude auth login` and try `/remote` again.";
  }

  if (normalized.includes("trust")) {
    return "This workspace has not been trusted yet. Run `claude` once inside the project directory, accept workspace trust, then try `/remote` again.";
  }

  if (normalized.includes("enoent") || normalized.includes("not found")) {
    return "Claude Code CLI is missing from the container. Install it before using `/remote`.";
  }

  return "Claude Remote Control failed to start. Check the app logs for the captured stdout/stderr snippet.";
}
