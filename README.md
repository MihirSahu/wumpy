# Discord Claude Remote Launcher

Single-service Discord bot that turns a channel into a lightweight project control plane:

- `/init` bootstraps a local repository with starter files and an initial commit
- `/remote` starts or returns a Claude Code Remote Control session in that repository
- `/status` reconciles and reports project + remote state
- `/stop-remote` stops the owned Claude process

The app is designed to run in Docker with persistent mounts for:

- `/data` for SQLite
- `/workspaces` for project repositories
- `/home/node` so Claude login state in `~/.claude/` and `~/.claude.json` survives restarts

## Stack

- Node.js 22
- TypeScript
- discord.js
- Fastify
- SQLite + Drizzle ORM
- GitHub CLI for repository creation
- Claude Code CLI for Remote Control handoff

## Local development

1. Copy `.env.example` to `.env` and fill in the Discord values.
2. Install dependencies with `npm install`.
3. Start the service with `npm run dev`.
4. In another shell, log in to the required CLIs:
   - `claude auth login`
   - `gh auth login`

## Docker

1. `docker compose up --build`
2. `docker compose exec app bash`
3. Inside the container:
   - `claude auth login`
   - `gh auth login`
4. Trust a workspace once by running `claude` inside a generated project folder if Claude asks for trust before Remote Control starts.

## Commands

- `/init summary:<one-line summary> [idea] [create_github]`
- `/remote`
- `/status`
- `/stop-remote`
