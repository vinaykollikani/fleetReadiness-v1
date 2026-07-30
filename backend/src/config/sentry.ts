import * as Sentry from '@sentry/node';

/**
 * Must be called before any other import that might throw, so instrumentation is
 * installed first. No-ops without SENTRY_DSN, which is the normal case in dev and test.
 */
export function initSentry(): void {
  if (!process.env.SENTRY_DSN) {
    return;
  }

  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV || 'development',
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0.1),
    // Request bodies can carry passwords and tokens — never ship them.
    sendDefaultPii: false,
    beforeSend(event) {
      if (event.request) {
        delete event.request.data;
        delete event.request.cookies;
        if (event.request.headers) {
          delete event.request.headers.authorization;
          delete event.request.headers['x-internal-service'];
        }
      }
      return event;
    },
  });
}

export function captureException(err: unknown): void {
  if (!process.env.SENTRY_DSN) {
    return;
  }
  Sentry.captureException(err);
}

export { Sentry };
