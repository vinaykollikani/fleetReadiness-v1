/**
 * Runs before every test file's module imports (jest `setupFiles`).
 *
 * `src/config/secrets.ts` validates these at import time and throws if they are
 * missing, so they must exist before any module under test is required.
 * These values are test-only and deliberately not the .env.example placeholders,
 * which secrets.ts rejects.
 */
process.env.NODE_ENV = process.env.NODE_ENV || 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-not-for-production';
process.env.INTERNAL_SERVICE_SECRET = process.env.INTERNAL_SERVICE_SECRET || 'test-internal-service-secret';
