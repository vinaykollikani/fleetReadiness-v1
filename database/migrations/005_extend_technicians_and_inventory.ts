import type { Knex } from 'knex';

const TRANSACTION_TYPE_CONSTRAINT = 'inventory_transactions_transaction_type_check';
const TRANSACTION_TYPES_WITH_DISPOSE = ['receive', 'reserve', 'consume', 'return', 'adjust', 'damage', 'dispose'];
const TRANSACTION_TYPES_WITHOUT_DISPOSE = ['receive', 'reserve', 'consume', 'return', 'adjust', 'damage'];

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('users', (table) => {
    table.string('phone');
  });

  await knex.schema.alterTable('parts', (table) => {
    table.string('part_number');
    table.string('category');
    table.text('description');
    table.unique(['organization_id', 'part_number']);
  });

  // Adjustments need to distinguish "disposed" (permanently written off) from "damaged"
  // (still tracked, may be repaired/returned) — extend the existing CHECK constraint.
  await knex.raw(`ALTER TABLE inventory_transactions DROP CONSTRAINT ${TRANSACTION_TYPE_CONSTRAINT}`);
  await knex.raw(
    `ALTER TABLE inventory_transactions ADD CONSTRAINT ${TRANSACTION_TYPE_CONSTRAINT} CHECK (transaction_type = ANY (ARRAY[${TRANSACTION_TYPES_WITH_DISPOSE.map((t) => `'${t}'::text`).join(', ')}]))`
  );
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`ALTER TABLE inventory_transactions DROP CONSTRAINT ${TRANSACTION_TYPE_CONSTRAINT}`);
  await knex.raw(
    `ALTER TABLE inventory_transactions ADD CONSTRAINT ${TRANSACTION_TYPE_CONSTRAINT} CHECK (transaction_type = ANY (ARRAY[${TRANSACTION_TYPES_WITHOUT_DISPOSE.map((t) => `'${t}'::text`).join(', ')}]))`
  );

  await knex.schema.alterTable('parts', (table) => {
    table.dropUnique(['organization_id', 'part_number']);
    table.dropColumn('part_number');
    table.dropColumn('category');
    table.dropColumn('description');
  });

  await knex.schema.alterTable('users', (table) => {
    table.dropColumn('phone');
  });
}
