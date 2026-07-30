/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/__tests__/**/*.test.ts'],
  // Must be setupFiles (not setupFilesAfterEnv) so the env vars exist before
  // src/config/secrets.ts is imported and validates them.
  setupFiles: ['<rootDir>/jest.setup.js'],
  transform: {
    '^.+\\.ts$': ['ts-jest', {}],
  },
};
