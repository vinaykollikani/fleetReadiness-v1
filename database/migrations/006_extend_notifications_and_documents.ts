import type { Knex } from 'knex';

const DOCUMENT_TYPES = ['manual', 'service_bulletin', 'work_instruction', 'safety_procedure', 'other'];
const DOCUMENT_TYPE_CHECK = 'documents_document_type_check';

const ORIGINAL_SEARCH_VECTOR_SQL = `to_tsvector('english', coalesce(title, '') || ' ' || coalesce(content_text, ''))`;
const EXTENDED_SEARCH_VECTOR_SQL = `to_tsvector('english', coalesce(title, '') || ' ' || coalesce(manufacturer, '') || ' ' || coalesce(model, '') || ' ' || coalesce(document_type, '') || ' ' || coalesce(content_text, ''))`;

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('notifications', (table) => {
    table.string('entity_type');
    table.uuid('entity_id');
  });

  await knex.schema.alterTable('documents', (table) => {
    table.renameColumn('doc_type', 'document_type');
    table.string('manufacturer');
    table.string('model');
    table.integer('file_size_bytes');
    table.string('mime_type');
  });

  await knex.raw(`ALTER TABLE documents ADD CONSTRAINT ${DOCUMENT_TYPE_CHECK} CHECK (document_type = ANY (ARRAY[${DOCUMENT_TYPES.map((t) => `'${t}'::text`).join(', ')}]))`);

  // version predates this feature as a plain integer counter; widen it to free-text
  // ("1.0", "2.1") to match how manufacturers actually version their documents.
  await knex.raw(`ALTER TABLE documents ALTER COLUMN version DROP DEFAULT`);
  await knex.raw(`ALTER TABLE documents ALTER COLUMN version TYPE varchar USING version::varchar`);
  await knex.raw(`ALTER TABLE documents ALTER COLUMN version SET DEFAULT '1.0'`);

  // search_vector is a STORED generated column (auto-maintained, can't be written to
  // directly) — extend its formula to also weigh manufacturer/model/document_type
  // rather than switching to an app-maintained column, which would risk going stale.
  await knex.raw('ALTER TABLE documents DROP COLUMN search_vector');
  await knex.raw(`ALTER TABLE documents ADD COLUMN search_vector tsvector GENERATED ALWAYS AS (${EXTENDED_SEARCH_VECTOR_SQL}) STORED`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('ALTER TABLE documents DROP COLUMN search_vector');
  await knex.raw(`ALTER TABLE documents ADD COLUMN search_vector tsvector GENERATED ALWAYS AS (${ORIGINAL_SEARCH_VECTOR_SQL}) STORED`);

  await knex.raw(`ALTER TABLE documents ALTER COLUMN version DROP DEFAULT`);
  await knex.raw(`ALTER TABLE documents ALTER COLUMN version TYPE integer USING version::integer`);
  await knex.raw(`ALTER TABLE documents ALTER COLUMN version SET DEFAULT 1`);

  await knex.raw(`ALTER TABLE documents DROP CONSTRAINT ${DOCUMENT_TYPE_CHECK}`);

  await knex.schema.alterTable('documents', (table) => {
    table.dropColumn('mime_type');
    table.dropColumn('file_size_bytes');
    table.dropColumn('model');
    table.dropColumn('manufacturer');
    table.renameColumn('document_type', 'doc_type');
  });

  await knex.schema.alterTable('notifications', (table) => {
    table.dropColumn('entity_id');
    table.dropColumn('entity_type');
  });
}
