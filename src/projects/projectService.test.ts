import { describe, expect, it } from "vitest";

import { createSlug, formatProjectName } from "./projectService";

describe("createSlug", () => {
  it("normalizes a one-line summary into a repo slug", () => {
    expect(
      createSlug("Personal CRM for founders & investors"),
    ).toBe("personal-crm-for-founders-investors");
  });

  it("falls back to project when everything is stripped", () => {
    expect(createSlug("!!!")).toBe("project");
  });
});

describe("formatProjectName", () => {
  it("converts a channel name into a title", () => {
    expect(formatProjectName("ai-meeting-copilot")).toBe("Ai Meeting Copilot");
  });
});
