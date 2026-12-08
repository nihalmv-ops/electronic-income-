import type http from 'http';
import { createApp } from './app';
import { connectDatabase, disconnectDatabase } from './config/database';
import { env } from './config/env';
// Ensure all Mongoose models and indexes are registered at startup
import './models';

let server: http.Server | undefined;

async function startServer(): Promise<void> {
  await connectDatabase();

  const app = createApp();
  server = app.listen(env.PORT, () => {
    console.log(
      `[Server] Electrical Service Manager API running on http://localhost:${env.PORT} (${env.NODE_ENV})`
    );
  });
}

async function shutdown(signal: string): Promise<void> {
  console.log(`[Server] Received ${signal}. Shutting down gracefully...`);
  try {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server!.close((err) => (err ? reject(err) : resolve()));
      });
    }
    await disconnectDatabase();
    process.exit(0);
  } catch (error) {
    console.error('[Server] Error during shutdown:', error);
    process.exit(1);
  }
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

startServer().catch((error) => {
  console.error('[Server] Failed to start:', error);
  process.exit(1);
});
