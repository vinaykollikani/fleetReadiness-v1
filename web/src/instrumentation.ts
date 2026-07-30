// Next.js calls register() once per server runtime. The configs are imported
// dynamically so the Node-only Sentry bundle never reaches the edge runtime.
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('../sentry.server.config');
  }

  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('../sentry.edge.config');
  }
}
