import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw('CREATE EXTENSION IF NOT EXISTS "pgcrypto"');

  // ---------------------------------------------------------------------
  // Tenancy
  // ---------------------------------------------------------------------

  await knex.schema.createTable('organizations', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('name').notNullable();
    table.string('slug').notNullable().unique();
    table.enu('status', ['active', 'suspended', 'cancelled'], { useNative: false, enumName: 'check' }).notNullable().defaultTo('active');
    table.jsonb('settings').notNullable().defaultTo('{}');
    table.timestamps(true, true);
  });

  await knex.schema.createTable('users', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('organization_id').notNullable().references('id').inTable('organizations').onDelete('CASCADE');
    table.string('email').notNullable();
    table.string('password_hash').notNullable();
    table.string('first_name').notNullable();
    table.string('last_name').notNullable();
    table.enu('status', ['active', 'invited', 'disabled'], { useNative: false, enumName: 'check' }).notNullable().defaultTo('invited');
    table.timestamp('last_login_at', { useTz: true });
    table.timestamps(true, true);

    table.unique(['organization_id', 'email']);
    table.index('organization_id');
    table.index('status');
  });

  await knex.schema.createTable('user_roles', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('organization_id').notNullable().references('id').inTable('organizations').onDelete('CASCADE');
    table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
    table
      .enu('role', ['admin', 'fleet_manager', 'maintenance_supervisor', 'technician', 'compliance_officer', 'viewer'], {
        useNative: false,
        enumName: 'check',
      })
      .notNullable();
    table.timestamps(true, true);

    table.unique(['user_id', 'role']);
    table.index('organization_id');
    table.index('user_id');
    table.index('role');
  });

  // ---------------------------------------------------------------------
  // Locations & Assets
  // ---------------------------------------------------------------------

  await knex.schema.createTable('locations', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('organization_id').notNullable().references('id').inTable('organizations').onDelete('CASCADE');
    table.string('name').notNullable();
    table.string('code').notNullable();
    table.enu('location_type', ['warehouse', 'field_site', 'headquarters'], { useNative: false, enumName: 'check' }).notNullable().defaultTo('field_site');
    table.string('address_line1');
    table.string('city');
    table.string('state');
    table.string('postal_code');
    table.string('country');
    table.decimal('latitude', 10, 7);
    table.decimal('longitude', 10, 7);
    table.timestamps(true, true);

    table.unique(['organization_id', 'code']);
    table.index('organization_id');
  });

  await knex.schema.createTable('assets', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('organization_id').notNullable().references('id').inTable('organizations').onDelete('CASCADE');
    table.uuid('location_id').references('id').inTable('locations').onDelete('SET NULL');
    table.string('code').notNullable();
    table.string('name').notNullable();
    table.string('serial_number');
    table.string('manufacturer');
    table.string('model');
    table.string('asset_type').notNullable();
    table.enu('status', ['new', 'active', 'maintenance', 'retired'], { useNative: false, enumName: 'check' }).notNullable().defaultTo('new');
    table.string('photo_url');
    table.date('purchased_at');
    table.date('warranty_expires_at');
    table.jsonb('metadata').notNullable().defaultTo('{}');
    table.timestamps(true, true);

    table.unique(['organization_id', 'code']);
    table.index('organization_id');
    table.index('location_id');
    table.index('status');
    table.index('asset_type');
  });

  await knex.schema.createTable('asset_components', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('organization_id').notNullable().references('id').inTable('organizations').onDelete('CASCADE');
    table.uuid('asset_id').notNullable().references('id').inTable('assets').onDelete('CASCADE');
    table.string('name').notNullable();
    table.string('component_type');
    table.string('serial_number');
    table.enu('status', ['active', 'removed', 'faulty'], { useNative: false, enumName: 'check' }).notNullable().defaultTo('active');
    table.date('installed_at');
    table.timestamps(true, true);

    table.index('organization_id');
    table.index('asset_id');
  });

  // ---------------------------------------------------------------------
  // Technicians
  // ---------------------------------------------------------------------

  await knex.schema.createTable('technicians', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('organization_id').notNullable().references('id').inTable('organizations').onDelete('CASCADE');
    table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
    table.uuid('location_id').references('id').inTable('locations').onDelete('SET NULL');
    table.string('employee_code');
    table.enu('status', ['available', 'busy', 'on_leave', 'inactive'], { useNative: false, enumName: 'check' }).notNullable().defaultTo('available');
    table.date('hire_date');
    table.timestamps(true, true);

    table.unique(['organization_id', 'user_id']);
    table.index('organization_id');
    table.index('location_id');
    table.index('status');
  });

  await knex.schema.createTable('technician_skills', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('organization_id').notNullable().references('id').inTable('organizations').onDelete('CASCADE');
    table.uuid('technician_id').notNullable().references('id').inTable('technicians').onDelete('CASCADE');
    table.string('skill_name').notNullable();
    table.enu('proficiency', ['novice', 'intermediate', 'expert'], { useNative: false, enumName: 'check' }).notNullable().defaultTo('novice');
    table.string('certification_issuer');
    table.date('certified_at');
    table.date('certification_expires_at');
    table.timestamps(true, true);

    table.unique(['technician_id', 'skill_name']);
    table.index('organization_id');
    table.index('technician_id');
    table.index('certification_expires_at');
  });

  await knex.schema.createTable('technician_availability', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('organization_id').notNullable().references('id').inTable('organizations').onDelete('CASCADE');
    table.uuid('technician_id').notNullable().references('id').inTable('technicians').onDelete('CASCADE');
    table.integer('day_of_week');
    table.time('start_time');
    table.time('end_time');
    table.date('exception_date');
    table.enu('exception_type', ['time_off', 'training', 'extra_availability'], { useNative: false, enumName: 'check' });
    table.text('notes');
    table.timestamps(true, true);

    table.index('organization_id');
    table.index('technician_id');
    table.index('exception_date');
  });

  // ---------------------------------------------------------------------
  // Defects, Cases, Work Orders, Inspections
  // ---------------------------------------------------------------------

  await knex.schema.createTable('defects', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('organization_id').notNullable().references('id').inTable('organizations').onDelete('CASCADE');
    table.uuid('asset_id').notNullable().references('id').inTable('assets').onDelete('CASCADE');
    table.uuid('reported_by').references('id').inTable('users').onDelete('SET NULL');
    table.string('title').notNullable();
    table.text('description');
    table.text('initial_diagnosis');
    table.enu('severity', ['critical', 'high', 'medium', 'low'], { useNative: false, enumName: 'check' }).notNullable();
    table.enu('status', ['open', 'merged', 'closed'], { useNative: false, enumName: 'check' }).notNullable().defaultTo('open');
    table.uuid('merged_into_defect_id').references('id').inTable('defects').onDelete('SET NULL');
    table.timestamps(true, true);

    table.index('organization_id');
    table.index('asset_id');
    table.index('severity');
    table.index('status');
  });

  await knex.schema.createTable('maintenance_cases', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('organization_id').notNullable().references('id').inTable('organizations').onDelete('CASCADE');
    table.uuid('defect_id').references('id').inTable('defects').onDelete('SET NULL');
    table.uuid('asset_id').notNullable().references('id').inTable('assets').onDelete('CASCADE');
    table.string('case_number').notNullable();
    table
      .enu('status', ['open', 'assigned', 'in_progress', 'inspection', 'completed', 'archived', 'on_hold', 'cancelled'], {
        useNative: false,
        enumName: 'check',
      })
      .notNullable()
      .defaultTo('open');
    table.enu('priority', ['critical', 'high', 'medium', 'low'], { useNative: false, enumName: 'check' }).notNullable().defaultTo('medium');
    table.specificType('required_skills', 'text[]');
    table.uuid('assigned_technician_id').references('id').inTable('technicians').onDelete('SET NULL');
    table.uuid('created_by').references('id').inTable('users').onDelete('SET NULL');
    table.timestamp('sla_due_at', { useTz: true });
    table.text('notes');
    table.timestamps(true, true);

    table.unique(['organization_id', 'case_number']);
    table.index('organization_id');
    table.index('asset_id');
    table.index('defect_id');
    table.index('assigned_technician_id');
    table.index('status');
    table.index('priority');
    table.index('sla_due_at');
  });

  await knex.schema.createTable('work_orders', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('organization_id').notNullable().references('id').inTable('organizations').onDelete('CASCADE');
    table.uuid('maintenance_case_id').notNullable().references('id').inTable('maintenance_cases').onDelete('CASCADE');
    table.uuid('asset_id').notNullable().references('id').inTable('assets').onDelete('CASCADE');
    table.uuid('technician_id').references('id').inTable('technicians').onDelete('SET NULL');
    table
      .enu('status', ['assigned', 'acknowledged', 'in_progress', 'paused', 'completed', 'cancelled'], { useNative: false, enumName: 'check' })
      .notNullable()
      .defaultTo('assigned');
    table.text('repair_procedure');
    table.integer('estimated_duration_minutes');
    table.integer('actual_duration_minutes');
    table.timestamp('acknowledged_at', { useTz: true });
    table.timestamp('started_at', { useTz: true });
    table.timestamp('completed_at', { useTz: true });
    table.timestamps(true, true);

    table.index('organization_id');
    table.index('maintenance_case_id');
    table.index('asset_id');
    table.index('technician_id');
    table.index('status');
  });

  await knex.schema.createTable('inspections', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('organization_id').notNullable().references('id').inTable('organizations').onDelete('CASCADE');
    table.uuid('work_order_id').notNullable().references('id').inTable('work_orders').onDelete('CASCADE');
    table.uuid('inspector_id').references('id').inTable('users').onDelete('SET NULL');
    table.enu('result', ['pass', 'fail', 'conditional'], { useNative: false, enumName: 'check' });
    table.text('notes');
    table.timestamp('signed_off_at', { useTz: true });
    table.timestamps(true, true);

    table.index('organization_id');
    table.index('work_order_id');
    table.index('result');
  });

  // ---------------------------------------------------------------------
  // Parts & Inventory
  // ---------------------------------------------------------------------

  await knex.schema.createTable('suppliers', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('organization_id').notNullable().references('id').inTable('organizations').onDelete('CASCADE');
    table.string('name').notNullable();
    table.string('contact_name');
    table.string('email');
    table.string('phone');
    table.text('address');
    table.timestamps(true, true);

    table.index('organization_id');
  });

  await knex.schema.createTable('parts', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('organization_id').notNullable().references('id').inTable('organizations').onDelete('CASCADE');
    table.uuid('preferred_supplier_id').references('id').inTable('suppliers').onDelete('SET NULL');
    table.string('sku').notNullable();
    table.string('name').notNullable();
    table.string('manufacturer');
    table.specificType('compatible_asset_types', 'text[]');
    table.decimal('unit_cost', 12, 2);
    table.timestamps(true, true);

    table.unique(['organization_id', 'sku']);
    table.index('organization_id');
    table.index('preferred_supplier_id');
  });

  await knex.schema.createTable('inventory', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('organization_id').notNullable().references('id').inTable('organizations').onDelete('CASCADE');
    table.uuid('part_id').notNullable().references('id').inTable('parts').onDelete('CASCADE');
    table.uuid('location_id').notNullable().references('id').inTable('locations').onDelete('CASCADE');
    table.integer('quantity_available').notNullable().defaultTo(0);
    table.integer('quantity_reserved').notNullable().defaultTo(0);
    table.integer('quantity_damaged').notNullable().defaultTo(0);
    table.integer('quantity_obsolete').notNullable().defaultTo(0);
    table.integer('reorder_threshold').notNullable().defaultTo(0);
    table.integer('reorder_quantity').notNullable().defaultTo(0);
    table.integer('lead_time_days');
    table.timestamps(true, true);

    table.unique(['part_id', 'location_id']);
    table.index('organization_id');
    table.index('part_id');
    table.index('location_id');
  });

  await knex.schema.createTable('inventory_transactions', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('organization_id').notNullable().references('id').inTable('organizations').onDelete('CASCADE');
    table.uuid('inventory_id').notNullable().references('id').inTable('inventory').onDelete('CASCADE');
    table.uuid('work_order_id').references('id').inTable('work_orders').onDelete('SET NULL');
    table
      .enu('transaction_type', ['receive', 'reserve', 'consume', 'return', 'adjust', 'damage'], { useNative: false, enumName: 'check' })
      .notNullable();
    table.integer('quantity').notNullable();
    table.text('notes');
    table.uuid('created_by').references('id').inTable('users').onDelete('SET NULL');
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

    table.index('organization_id');
    table.index('inventory_id');
    table.index('work_order_id');
    table.index('transaction_type');
    table.index('created_at');
  });

  await knex.schema.createTable('purchase_orders', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('organization_id').notNullable().references('id').inTable('organizations').onDelete('CASCADE');
    table.uuid('supplier_id').notNullable().references('id').inTable('suppliers').onDelete('RESTRICT');
    table.string('po_number').notNullable();
    table.enu('status', ['draft', 'submitted', 'approved', 'received', 'cancelled'], { useNative: false, enumName: 'check' }).notNullable().defaultTo('draft');
    table.jsonb('line_items').notNullable().defaultTo('[]');
    table.decimal('total_cost', 12, 2);
    table.uuid('created_by').references('id').inTable('users').onDelete('SET NULL');
    table.timestamp('ordered_at', { useTz: true });
    table.timestamp('expected_at', { useTz: true });
    table.timestamp('received_at', { useTz: true });
    table.timestamps(true, true);

    table.unique(['organization_id', 'po_number']);
    table.index('organization_id');
    table.index('supplier_id');
    table.index('status');
  });

  // ---------------------------------------------------------------------
  // Documents (with full-text search)
  // ---------------------------------------------------------------------

  await knex.schema.createTable('documents', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('organization_id').notNullable().references('id').inTable('organizations').onDelete('CASCADE');
    table.string('title').notNullable();
    table.string('doc_type');
    table.string('asset_type');
    table.specificType('tags', 'text[]');
    table.string('file_url').notNullable();
    table.integer('version').notNullable().defaultTo(1);
    table.uuid('superseded_by_document_id').references('id').inTable('documents').onDelete('SET NULL');
    table.uuid('uploaded_by').references('id').inTable('users').onDelete('SET NULL');
    table.text('content_text');
    table.timestamps(true, true);

    table.index('organization_id');
    table.index('doc_type');
    table.index('asset_type');
  });

  await knex.raw(`
    ALTER TABLE documents
    ADD COLUMN search_vector tsvector
    GENERATED ALWAYS AS (
      to_tsvector('english', coalesce(title, '') || ' ' || coalesce(content_text, ''))
    ) STORED
  `);
  await knex.raw('CREATE INDEX documents_search_vector_idx ON documents USING GIN (search_vector)');

  // ---------------------------------------------------------------------
  // Audit Log (append-only) & Notifications
  // ---------------------------------------------------------------------

  await knex.schema.createTable('audit_log', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('organization_id').notNullable().references('id').inTable('organizations').onDelete('CASCADE');
    table.uuid('user_id').references('id').inTable('users').onDelete('SET NULL');
    table.string('entity_type').notNullable();
    table.uuid('entity_id').notNullable();
    table.string('action').notNullable();
    table.jsonb('before_state');
    table.jsonb('after_state');
    table.string('ip_address');
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

    table.index('organization_id');
    table.index('user_id');
    table.index(['entity_type', 'entity_id']);
    table.index('created_at');
  });

  // Compliance requirement: audit_log rows must be immutable once written.
  await knex.raw(`
    CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
    RETURNS TRIGGER AS $$
    BEGIN
      RAISE EXCEPTION 'audit_log rows are immutable and cannot be updated or deleted';
    END;
    $$ LANGUAGE plpgsql
  `);
  await knex.raw(`
    CREATE TRIGGER audit_log_immutable
    BEFORE UPDATE OR DELETE ON audit_log
    FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation()
  `);

  await knex.schema.createTable('notifications', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('organization_id').notNullable().references('id').inTable('organizations').onDelete('CASCADE');
    table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
    table.string('type').notNullable();
    table.string('title').notNullable();
    table.text('body');
    table.enu('channel', ['in_app', 'email', 'sms'], { useNative: false, enumName: 'check' }).notNullable().defaultTo('in_app');
    table.timestamp('read_at', { useTz: true });
    table.timestamps(true, true);

    table.index('organization_id');
    table.index('user_id');
    table.index('type');
    table.index('read_at');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP TRIGGER IF EXISTS audit_log_immutable ON audit_log');
  await knex.raw('DROP FUNCTION IF EXISTS prevent_audit_log_mutation');

  await knex.schema.dropTableIfExists('notifications');
  await knex.schema.dropTableIfExists('audit_log');
  await knex.schema.dropTableIfExists('documents');
  await knex.schema.dropTableIfExists('purchase_orders');
  await knex.schema.dropTableIfExists('inventory_transactions');
  await knex.schema.dropTableIfExists('inventory');
  await knex.schema.dropTableIfExists('parts');
  await knex.schema.dropTableIfExists('suppliers');
  await knex.schema.dropTableIfExists('inspections');
  await knex.schema.dropTableIfExists('work_orders');
  await knex.schema.dropTableIfExists('maintenance_cases');
  await knex.schema.dropTableIfExists('defects');
  await knex.schema.dropTableIfExists('technician_availability');
  await knex.schema.dropTableIfExists('technician_skills');
  await knex.schema.dropTableIfExists('technicians');
  await knex.schema.dropTableIfExists('asset_components');
  await knex.schema.dropTableIfExists('assets');
  await knex.schema.dropTableIfExists('locations');
  await knex.schema.dropTableIfExists('user_roles');
  await knex.schema.dropTableIfExists('users');
  await knex.schema.dropTableIfExists('organizations');
}
