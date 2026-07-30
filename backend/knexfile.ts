import type { Knex } from 'knex';
import * as path from 'path';
import dotenv from 'dotenv';

dotenv.config();

const baseConfig: Knex.Config = {
  client: 'pg',
  connection: process.env.DATABASE_URL || 'postgresql://fleet_user:fleet_password@localhost:5433/fleet_readiness',
  pool: {
    min: Number(process.env.DATABASE_POOL_MIN) || 2,
    max: Number(process.env.DATABASE_POOL_MAX) || 10,
  },
  migrations: {
    directory: path.join(__dirname, '../database/migrations'),
    extension: 'ts',
    tableName: 'knex_migrations',
  },
  seeds: {
    directory: path.join(__dirname, '../database/seeds'),
    extension: 'ts',
  },
};

const config: Record<string, Knex.Config> = {
  development: baseConfig,
  test: {
    ...baseConfig,
    connection:
      process.env.TEST_DATABASE_URL ||
      'postgresql://fleet_user:fleet_password@localhost:5433/fleet_readiness_test',
  },
  production: {
    ...baseConfig,
    connection: process.env.DATABASE_URL,
    pool: {
      min: Number(process.env.DATABASE_POOL_MIN) || 2,
      max: Number(process.env.DATABASE_POOL_MAX) || 20,
    },
  },
};

export default config;
