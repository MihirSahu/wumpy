import { describe, expect, it } from "vitest";

import { formatRemoteStartupFailure } from "./claudeAuth";

describe("formatRemoteStartupFailure", () => {
  it("maps auth failures to a login hint", () => {
    expect(formatRemoteStartupFailure("please login first")).toContain(
      "claude auth login",
    );
  });

  it("maps trust failures to a workspace trust hint", () => {
    expect(formatRemoteStartupFailure("workspace trust required")).toContain(
      "workspace has not been trusted",
    );
  });
});
