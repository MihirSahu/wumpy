FROM node:22-bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive
ENV NODE_ENV=production
ENV DATA_DIR=/data
ENV DATABASE_PATH=/data/app.db
ENV WORKSPACES_ROOT=/workspaces
ENV PORT=3000
ENV HOME=/home/node

RUN apt-get update && apt-get install -y --no-install-recommends \
  bash \
  ca-certificates \
  git \
  gh \
  g++ \
  make \
  python3 \
  tini \
  && rm -rf /var/lib/apt/lists/*

RUN npm install -g @anthropic-ai/claude-code

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --include=dev

COPY tsconfig.json drizzle.config.ts ./
COPY drizzle ./drizzle
COPY src ./src
COPY README.md ./
COPY .env.example ./

RUN npm run build && npm prune --omit=dev

RUN mkdir -p /data /workspaces /home/node \
  && chown -R node:node /app /data /workspaces /home/node

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then((response) => { if (!response.ok) process.exit(1); }).catch(() => process.exit(1))"

ENTRYPOINT ["tini", "--"]
CMD ["npm", "run", "start"]
