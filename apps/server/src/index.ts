import { closeDatabase } from "./db/client.js";
import { env } from "./env.js";
import { createServer } from "./server.js";

const server = createServer();

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  server.log.info({ signal }, "Shutting down");
  await server.close();
  await closeDatabase();
}

process.on("SIGINT", (signal) => {
  void shutdown(signal).finally(() => process.exit(0));
});

process.on("SIGTERM", (signal) => {
  void shutdown(signal).finally(() => process.exit(0));
});

try {
  await server.listen({
    host: env.API_HOST,
    port: env.API_PORT,
  });
} catch (error) {
  server.log.error(error);
  await closeDatabase();
  process.exit(1);
}
