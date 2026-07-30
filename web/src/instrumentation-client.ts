import * as Sentry from '@sentry/nextjs';

// No-ops without a DSN, which is the normal case in development.
Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.NEXT_PUBLIC_ENVIRONMENT || 'development',
  tracesSampleRate: 0.1,
  // Auth tokens live in localStorage and request bodies carry passwords — keep both
  // out of error reports.
  sendDefaultPii: false,
});

// Inert on the pages router; picked up by Next once this app moves to /app.
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
