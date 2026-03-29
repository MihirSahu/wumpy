import { INITIAL_COMMIT_MESSAGE } from "../config/constants";
import { UserFacingError } from "../utils/errors";
import { runCommand } from "../utils/childProcess";

type GitIdentity = {
  name: string;
  email: string;
};

export class GitService {
  async ensureAvailable(): Promise<void> {
    const result = await runCommand("git", ["--version"]);
    if (!result.ok) {
      throw new UserFacingError("Git is not available in the container.");
    }
  }

  async initializeRepository(
    localPath: string,
    identity: GitIdentity,
  ): Promise<void> {
    await this.run(localPath, ["init", "--initial-branch=main"]);
    await this.run(localPath, ["config", "user.name", identity.name]);
    await this.run(localPath, ["config", "user.email", identity.email]);
  }

  async createInitialCommit(localPath: string): Promise<void> {
    await this.run(localPath, ["add", "."]);
    await this.run(localPath, ["commit", "-m", INITIAL_COMMIT_MESSAGE]);
  }

  async amendLastCommit(localPath: string): Promise<void> {
    await this.run(localPath, ["add", "README.md"]);
    await this.run(localPath, ["commit", "--amend", "--no-edit"]);
  }

  async pushMain(localPath: string): Promise<void> {
    await this.run(localPath, ["push", "-u", "origin", "main"]);
  }

  private async run(localPath: string, args: string[]): Promise<void> {
    const result = await runCommand("git", args, { cwd: localPath });
    if (!result.ok) {
      throw new UserFacingError(
        `Git command failed: ${result.command}`,
        result.stderr.trim() || result.stdout.trim(),
      );
    }
  }
}
