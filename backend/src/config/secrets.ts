/**
 * Fail-fast validation for security-critical secrets.
 *
 * Previously JWT_SECRET was read as `process.env.JWT_SECRET || 'your-secret-key-…'`
 * in two separate files. If the variable was unset in production the server booted
 * normally and signed tokens with a string committed to this repository — anyone
 * could forge a token for any tenant. These are validated once, at import time, so
 * a misconfigured deployment crashes on startup instead of running insecurely.
 */

/** The literal that used to be the fallback, and still ships in .env.example. */
const EXAMPLE_VALUES = new Set([
  'your-secret-key-change-in-production',
  'generate-with-openssl-rand-base64-64',
  'change-this-in-production',
]);

const MIN_SECRET_LENGTH = 16;

function requireSecret(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(
      `[FATAL] Environment variable ${name} is not set. ` +
        `The server cannot start safely without it. ` +
        `Generate one with: openssl rand -base64 64`
    );
  }

  if (EXAMPLE_VALUES.has(value)) {
    throw new Error(
      `[FATAL] ${name} is set to the placeholder value from .env.example. ` +
        `Generate a real secret: openssl rand -base64 64`
    );
  }

  if (process.env.NODE_ENV === 'production' && value.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `[FATAL] ${name} is too short (${value.length} chars). ` +
        `Use at least ${MIN_SECRET_LENGTH} characters in production.`
    );
  }

  return value;
}

export const JWT_SECRET = requireSecret('JWT_SECRET');
export const INTERNAL_SERVICE_SECRET = requireSecret('INTERNAL_SERVICE_SECRET');
