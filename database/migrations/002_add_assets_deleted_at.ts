import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('assets', (table) => {
    table.timestamp('deleted_at', { useTz: true });
  });
  await knex.raw('CREATE INDEX assets_deleted_at_idx ON assets (deleted_at)');
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP INDEX IF EXISTS assets_deleted_at_idx');
  await knex.schema.alterTable('assets', (table) => {
    table.dropColumn('deleted_at');
  });
}
