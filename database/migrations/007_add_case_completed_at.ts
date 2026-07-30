import type { Knex } from 'knex';

/**
 * `avg_resolution_hours` was computed as `updated_at - created_at` because there was
 * no completion timestamp — so any later edit to a completed case (a note, a priority
 * correction) permanently inflated the metric. This adds a real column.
 *
 * Existing completed cases are backfilled from the audit log, which records the
 * status transition that completed them.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('maintenance_cases', (table) => {
    table.timestamp('completed_at', { useTz: true });
  });

  await knex.raw(`
    UPDATE maintenance_cases mc
    SET completed_at = (
      SELECT al.created_at
      FROM audit_log al
      WHERE al.entity_type = 'case'
        AND al.entity_id = mc.id
        AND al.after_state->>'status' = 'completed'
      ORDER BY al.created_at ASC
      LIMIT 1
    )
    WHERE mc.status = 'completed'
  `);

  // Cases completed before the audit log captured the transition (or seeded directly)
  // have no audit row to read; fall back to updated_at so the metric has a value at all.
  await knex.raw(`
    UPDATE maintenance_cases
    SET completed_at = updated_at
    WHERE status = 'completed' AND completed_at IS NULL
  `);

  await knex.raw('CREATE INDEX maintenance_cases_completed_at_idx ON maintenance_cases (completed_at)');
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP INDEX IF EXISTS maintenance_cases_completed_at_idx');
  await knex.schema.alterTable('maintenance_cases', (table) => {
    table.dropColumn('completed_at');
  });
}
