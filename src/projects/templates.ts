type TemplateContext = {
  projectName: string;
  summary: string;
  channelName: string;
  createdAt: string;
  repoUrl?: string | null;
  idea?: string | null;
};

export function buildReadmeTemplate({
  projectName,
  summary,
  channelName,
  createdAt,
  repoUrl,
}: TemplateContext): string {
  return `# ${projectName}

## Summary
${summary}

## Status
Initialized via Discord Claude Remote Launcher.

## Context
- Discord channel: #${channelName}
- GitHub repo: ${repoUrl ?? "Not created yet"}
- Created: ${createdAt}

## Next step
Start a Remote Control session with \`/remote\` and continue the project in Claude Code.
`;
}

export function buildIdeaTemplate({
  channelName,
  idea,
}: TemplateContext): string {
  return `# Idea

## Initial Idea
${idea?.trim() || "Add the initial idea here."}

## Project Context
This project was created from Discord channel \`#${channelName}\` using the Discord Claude Remote Launcher.

## Goals
- 
- 
- 

## Constraints
- Use Claude Code via Remote Control
- Repository initialized before implementation
- Keep initial setup lightweight

## Open Questions
- 
- 
- 

## Next Suggested Step
Use \`/remote\`, open the session in Claude mobile or claude.ai/code, and decide the scaffold and implementation plan there.
`;
}

export function buildGitignoreTemplate(): string {
  return `.DS_Store
.env
.env.*
node_modules
dist
build
coverage
*.log
.tmp
.tmp/
`;
}

export function buildClaudeMdTemplate(): string {
  return `# Claude Code Instructions

See @README.md for the project summary and @IDEA.md for the fuller brief.

## Project workflow
- Start by reading \`README.md\` and \`IDEA.md\`.
- Treat this repository as newly initialized unless the files clearly show otherwise.
- Begin in planning mode.
- Do not edit files, create files, or run build/install commands until I explicitly approve implementation.

## Planning behavior
- First, restate the goal in your own words.
- Then propose:
  1. recommended stack
  2. architecture
  3. file/folder structure
  4. step-by-step implementation plan
  5. risks and open questions
- Prefer the smallest viable scaffold that fits the goal.
- Ask clarifying questions only if a missing detail would materially change the implementation.

## Build trigger
- Only begin implementation after I clearly say one of:
  - BUILD
  - START BUILDING
  - IMPLEMENT THE PLAN

## Build expectations
- Once implementation is approved, create the minimal scaffold needed.
- Keep the first pass lightweight and easy to revise.
- Explain major tradeoffs before making irreversible choices.

## Context sources
- \`README.md\` contains the high-level summary.
- \`IDEA.md\` contains the fuller project brief.
`;
}

export function buildClaudeSettingsTemplate(): string {
  return `${JSON.stringify(
    {
      permissions: {
        defaultMode: "plan",
      },
    },
    null,
    2,
  )}
`;
}
