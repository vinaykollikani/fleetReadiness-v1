import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('defects', (table) => {
    table.jsonb('photo_urls').notNullable().defaultTo('[]');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('defects', (table) => {
    table.dropColumn('photo_urls');
  });
}
