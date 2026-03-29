import { UserFacingError } from "../utils/errors";
import { runCommand } from "../utils/childProcess";

type CreateGithubRepositoryInput = {
  localPath: string;
  repoName: string;
  summary: string;
  owner?: string;
};

export type GithubRepository = {
  name: string;
  fullName: string;
  url: string;
};

export class GithubService {
  async ensureAvailable(): Promise<void> {
    const result = await runCommand("gh", ["--version"]);
    if (!result.ok) {
      throw new UserFacingError("GitHub CLI is not available in the container.");
    }
  }

  async createPrivateRepository(
    input: CreateGithubRepositoryInput,
  ): Promise<GithubRepository> {
    await this.ensureAvailable();
    await this.ensureAuthenticated();

    const owner = input.owner ?? (await this.getAuthenticatedOwner());
    const fullName = `${owner}/${input.repoName}`;
    const createResult = await runCommand("gh", [
      "repo",
      "create",
      fullName,
      "--private",
      "--description",
      input.summary,
      "--source",
      input.localPath,
      "--remote",
      "origin",
    ]);

    if (!createResult.ok) {
      throw new UserFacingError(
        `GitHub repository creation failed for ${fullName}.`,
        createResult.stderr.trim() || createResult.stdout.trim(),
      );
    }

    return {
      name: input.repoName,
      fullName,
      url: await this.getRepositoryUrl(fullName),
    };
  }

  private async ensureAuthenticated(): Promise<void> {
    const result = await runCommand("gh", ["auth", "status"]);
    if (!result.ok) {
      throw new UserFacingError(
        "GitHub CLI is not logged in inside the container. Run `gh auth login` first.",
        result.stderr.trim() || result.stdout.trim(),
      );
    }
  }

  private async getAuthenticatedOwner(): Promise<string> {
    const result = await runCommand("gh", ["api", "user", "--jq", ".login"]);
    if (!result.ok) {
      throw new UserFacingError(
        "Unable to determine the authenticated GitHub owner.",
        result.stderr.trim() || result.stdout.trim(),
      );
    }

    return result.stdout.trim();
  }

  private async getRepositoryUrl(fullName: string): Promise<string> {
    const result = await runCommand("gh", [
      "repo",
      "view",
      fullName,
      "--json",
      "url",
      "--jq",
      ".url",
    ]);

    if (!result.ok || !result.stdout.trim()) {
      return `https://github.com/${fullName}`;
    }

    return result.stdout.trim();
  }
}
