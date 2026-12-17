import { app } from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { env } from './config/env.js';
import { startEscalationWorker, stopEscalationWorker } from './services/escalationService.js';
import { startHealthPoller, stopHealthPoller } from './services/healthPoller.js';

let server;

async function start() {
  await connectDB();
  console.log('Connected to MongoDB');

  server = app.listen(env.PORT, () => {
    console.log(`Vigil server listening on port ${env.PORT}`);
  });

  startHealthPoller(env.POLL_INTERVAL_MS);
  startEscalationWorker(env.ESCALATION_TICK_MS);
}

async function shutdown(signal) {
  console.log(`Received ${signal}, shutting down`);
  stopHealthPoller();
  stopEscalationWorker();

  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await disconnectDB();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
