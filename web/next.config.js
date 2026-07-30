const { withSentryConfig } = require('@sentry/nextjs');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Emits .next/standalone with a self-contained server.js — the Docker runtime
  // stage copies only that, instead of the whole node_modules tree.
  output: 'standalone',
};

// Source-map upload is skipped unless SENTRY_AUTH_TOKEN is present, so local and CI
// builds work unchanged without Sentry credentials.
module.exports = withSentryConfig(nextConfig, {
  silent: true,
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  // A failed symbol upload must not fail the build.
  errorHandler: () => {},
  widenClientFileUpload: true,
  webpack: {
    treeshake: { removeDebugLogging: true },
  },
});
