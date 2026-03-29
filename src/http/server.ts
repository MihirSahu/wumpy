import Fastify, { type FastifyInstance } from "fastify";
import type { Logger } from "pino";

import type { Env } from "../config/env";

export async function startHttpServer(
  env: Env,
  logger: Logger,
): Promise<FastifyInstance> {
  const server = Fastify({ logger: false });

  server.get("/health", async () => ({
    ok: true,
    environment: env.NODE_ENV,
  }));

  await server.listen({
    host: "0.0.0.0",
    port: env.PORT,
  });

  logger.info({ port: env.PORT }, "HTTP server listening");
  return server;
}
