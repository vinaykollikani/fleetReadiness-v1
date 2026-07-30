import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('maintenance_cases', (table) => {
    table.string('title');
    table.text('description');
  });

  await knex.schema.alterTable('work_orders', (table) => {
    table.string('work_order_number');
    table.string('title');
    table.text('description');
    table.enu('priority', ['critical', 'high', 'medium', 'low'], { useNative: false, enumName: 'check' }).notNullable().defaultTo('medium');
    table.jsonb('parts_used').notNullable().defaultTo('[]');
    table.jsonb('photo_urls').notNullable().defaultTo('[]');
    table.text('notes');
    // Additive alongside the existing *_duration_minutes columns (kept in sync by the
    // service layer) rather than replacing them, since older rows/queries rely on minutes.
    table.decimal('estimated_hours', 6, 2);
    table.decimal('actual_hours', 6, 2);
    table.unique(['organization_id', 'work_order_number']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('work_orders', (table) => {
    table.dropUnique(['organization_id', 'work_order_number']);
    table.dropColumn('work_order_number');
    table.dropColumn('title');
    table.dropColumn('description');
    table.dropColumn('priority');
    table.dropColumn('parts_used');
    table.dropColumn('photo_urls');
    table.dropColumn('notes');
    table.dropColumn('estimated_hours');
    table.dropColumn('actual_hours');
  });

  await knex.schema.alterTable('maintenance_cases', (table) => {
    table.dropColumn('title');
    table.dropColumn('description');
  });
}
