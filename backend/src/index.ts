// Fleet Readiness Platform - Backend API Server

import dotenv from 'dotenv';
dotenv.config();

// Sentry must be initialised before anything that could throw, so its
// instrumentation is in place for the rest of the boot sequence.
import { initSentry } from './config/sentry';
initSentry();

// Imported after dotenv so config/secrets.ts sees the loaded environment. It
// validates JWT_SECRET and INTERNAL_SERVICE_SECRET at import time and throws if
// they are missing or still set to the .env.example placeholders.
import app from './app';
import logger from './utils/logger';

const PORT = process.env.PORT || 3000;

const server = app.listen(PORT, () => {
  logger.info({ port: PORT, environment: process.env.NODE_ENV || 'development' }, 'Fleet Readiness API listening');
  // eslint-disable-next-line no-console
  console.log(`\n✅ Fleet Readiness API Server running on http://localhost:${PORT}`);
  // eslint-disable-next-line no-console
  console.log(`📍 Health check: http://localhost:${PORT}/health`);
  // eslint-disable-next-line no-console
  console.log(`📚 API docs: http://localhost:${PORT}/api/v1\n`);
});

/** Finish in-flight requests before exiting so a deploy doesn't drop connections. */
function shutdown(signal: string): void {
  logger.info({ signal }, 'Shutting down');
  server.close(() => process.exit(0));
  // Don't hang forever on a stuck connection.
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
