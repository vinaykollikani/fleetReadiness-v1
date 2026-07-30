import knex, { Knex } from 'knex';

const config: Knex.Config = {
  client: 'pg',
  connection: process.env.DATABASE_URL || 'postgresql://fleet_user:fleet_password@localhost:5433/fleet_readiness',
  pool: {
    min: Number(process.env.DATABASE_POOL_MIN) || 2,
    max: Number(process.env.DATABASE_POOL_MAX) || 10,
  },
};

export const db: Knex = knex(config);

export default db;
