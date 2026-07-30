import type { Knex } from 'knex';
import bcrypt from 'bcryptjs';

const DAY_MS = 24 * 60 * 60 * 1000;
const addDays = (days: number) => new Date(Date.now() + days * DAY_MS);

export async function seed(knex: Knex): Promise<void> {
  // Clear in FK-safe order so this seed can be re-run against a dirty dev DB.
  // audit_log has a BEFORE UPDATE OR DELETE trigger enforcing immutability. Deleting
  // organizations (ON DELETE CASCADE) and users (ON DELETE SET NULL) below both touch
  // audit_log rows under the hood, which fires that trigger even though we never call
  // .del() on audit_log directly — so we disable it for the duration of this cleanup.
  await knex.raw('ALTER TABLE audit_log DISABLE TRIGGER ALL');
  await knex('notifications').del();
  await knex('audit_log').del();
  await knex('documents').del();
  await knex('purchase_orders').del();
  await knex('inventory_transactions').del();
  await knex('inventory').del();
  await knex('parts').del();
  await knex('suppliers').del();
  await knex('inspections').del();
  await knex('work_orders').del();
  await knex('maintenance_cases').del();
  await knex('defects').del();
  await knex('technician_availability').del();
  await knex('technician_skills').del();
  await knex('technicians').del();
  await knex('asset_components').del();
  await knex('assets').del();
  await knex('locations').del();
  await knex('user_roles').del();
  await knex('users').del();
  await knex('organizations').del();
  await knex.raw('ALTER TABLE audit_log ENABLE TRIGGER ALL');

  const passwordHash = await bcrypt.hash('Password123!', 10);

  const [org] = await knex('organizations')
    .insert({ name: 'Acme Fleet Services', slug: 'acme-fleet', status: 'active' })
    .returning('*');

  // --- Locations (5) -----------------------------------------------------
  const locationSeeds = [
    { name: 'Central Warehouse', code: 'WH-01', location_type: 'warehouse', city: 'Columbus', state: 'OH' },
    { name: 'North Field Site', code: 'FS-01', location_type: 'field_site', city: 'Cleveland', state: 'OH' },
    { name: 'South Field Site', code: 'FS-02', location_type: 'field_site', city: 'Cincinnati', state: 'OH' },
    { name: 'East Field Site', code: 'FS-03', location_type: 'field_site', city: 'Pittsburgh', state: 'PA' },
    { name: 'Headquarters', code: 'HQ-01', location_type: 'headquarters', city: 'Columbus', state: 'OH' },
  ];
  const locations = await knex('locations')
    .insert(locationSeeds.map((l) => ({ ...l, organization_id: org.id, country: 'USA' })))
    .returning('*');

  // --- Users: 10 office users covering various non-technician roles -----
  const officeUsers = [
    { role: 'admin', first: 'Alice', last: 'Admin' },
    { role: 'fleet_manager', first: 'Sarah', last: 'Chen' },
    { role: 'fleet_manager', first: 'Diego', last: 'Alvarez' },
    { role: 'maintenance_supervisor', first: 'Marcus', last: 'Diaz' },
    { role: 'maintenance_supervisor', first: 'Priya', last: 'Nair' },
    { role: 'compliance_officer', first: 'Janet', last: 'Wu' },
    { role: 'compliance_officer', first: 'Omar', last: 'Farouk' },
    { role: 'viewer', first: 'Morgan', last: 'Reed' },
    { role: 'viewer', first: 'Casey', last: 'Nguyen' },
    { role: 'viewer', first: 'Riley', last: 'Thompson' },
  ] as const;

  const officeUserRows = await knex('users')
    .insert(
      officeUsers.map((u) => ({
        organization_id: org.id,
        email: `${u.first.toLowerCase()}.${u.last.toLowerCase()}@acmefleet.test`,
        password_hash: passwordHash,
        first_name: u.first,
        last_name: u.last,
        status: 'active',
      }))
    )
    .returning('*');

  await knex('user_roles').insert(
    officeUserRows.map((u: any, i: number) => ({
      organization_id: org.id,
      user_id: u.id,
      role: officeUsers[i].role,
    }))
  );

  const supervisorUser = officeUserRows[3]; // Marcus Diaz
  const complianceUser = officeUserRows[5]; // Janet Wu

  // --- Users: 10 field technicians -----------------------------------------
  const technicianUsers = [
    { first: 'Alex', last: 'Kim' },
    { first: 'Jordan', last: 'Lee' },
    { first: 'Sam', last: 'Patel' },
    { first: 'Taylor', last: 'Brooks' },
    { first: 'Jamie', last: 'Rivera' },
    { first: 'Drew', last: 'Coleman' },
    { first: 'Avery', last: 'Singh' },
    { first: 'Quinn', last: 'Delgado' },
    { first: 'Hayden', last: 'Ortiz' },
    { first: 'Reese', last: 'Bennett' },
  ] as const;

  const technicianUserRows = await knex('users')
    .insert(
      technicianUsers.map((u) => ({
        organization_id: org.id,
        email: `${u.first.toLowerCase()}.${u.last.toLowerCase()}@acmefleet.test`,
        password_hash: passwordHash,
        first_name: u.first,
        last_name: u.last,
        status: 'active',
      }))
    )
    .returning('*');

  await knex('user_roles').insert(
    technicianUserRows.map((u: any) => ({
      organization_id: org.id,
      user_id: u.id,
      role: 'technician',
    }))
  );

  const technicianStatuses = ['available', 'available', 'available', 'busy', 'busy', 'available', 'on_leave', 'available', 'busy', 'available'];
  const technicians = await knex('technicians')
    .insert(
      technicianUserRows.map((u: any, i: number) => ({
        organization_id: org.id,
        user_id: u.id,
        location_id: locations[i % locations.length].id,
        employee_code: `TECH-${String(i + 1).padStart(3, '0')}`,
        status: technicianStatuses[i],
        hire_date: addDays(-365 * (1 + (i % 5))),
      }))
    )
    .returning('*');

  // --- Technician skills ---------------------------------------------------
  const skillPool = ['drone_repair', 'engine_diagnostics', 'electrical_systems', 'hydraulics', 'avionics', 'software_calibration', 'welding', 'hvac'];
  const proficiencies = ['novice', 'intermediate', 'expert'];
  const skillRows: any[] = [];
  technicians.forEach((tech: any, i: number) => {
    const skillsForTech = [skillPool[i % skillPool.length], skillPool[(i + 3) % skillPool.length]];
    skillsForTech.forEach((skill, j) => {
      skillRows.push({
        organization_id: org.id,
        technician_id: tech.id,
        skill_name: skill,
        proficiency: proficiencies[(i + j) % proficiencies.length],
        certification_issuer: j === 0 ? 'FAA Part 107' : null,
        certified_at: j === 0 ? addDays(-200) : null,
        // Mix of already-expired and future-expiring certs to exercise expiry alerts.
        certification_expires_at: j === 0 ? addDays(i % 3 === 0 ? -10 : 180) : null,
      });
    });
  });
  await knex('technician_skills').insert(skillRows);

  // --- Assets (20) -----------------------------------------------------------
  const assetTypes: Record<string, string[]> = {
    drone: ['DJI', 'Skydio', 'Parrot'],
    generator: ['Generac', 'Cummins', 'Caterpillar'],
    utility_vehicle: ['Polaris', 'John Deere', 'Kubota'],
    inspection_robot: ['Boston Dynamics', 'ANYbotics'],
  };
  const assetTypeNames = Object.keys(assetTypes);
  const assetStatusCycle = ['active', 'active', 'active', 'maintenance', 'new'];

  const assetSeeds = Array.from({ length: 20 }, (_, i) => {
    const type = assetTypeNames[i % assetTypeNames.length];
    const manufacturers = assetTypes[type];
    const manufacturer = manufacturers[i % manufacturers.length];
    return {
      organization_id: org.id,
      location_id: locations[i % locations.length].id,
      code: `AST-${String(i + 1).padStart(3, '0')}`,
      name: `${manufacturer} ${type.replace('_', ' ')} #${i + 1}`,
      serial_number: `SN-${type.slice(0, 3).toUpperCase()}-${1000 + i}`,
      manufacturer,
      model: `${type.slice(0, 2).toUpperCase()}-${100 + i}`,
      asset_type: type,
      status: assetStatusCycle[i % assetStatusCycle.length],
      purchased_at: addDays(-365 * (1 + (i % 4))),
      warranty_expires_at: addDays(365 * (1 + (i % 3))),
    };
  });
  const assets = await knex('assets').insert(assetSeeds).returning('*');

  // --- Defects (15) ------------------------------------------------------------
  const defectTitles = [
    'Battery not holding charge',
    'Unusual vibration during operation',
    'GPS signal loss',
    'Hydraulic leak detected',
    'Sensor calibration drift',
    'Cracked propeller blade',
    'Engine overheating',
    'Software crash on startup',
    'Broken suspension arm',
    'Corroded wiring harness',
    'Loose panel fastening',
    'Camera gimbal malfunction',
    'Fuel line blockage',
    'Brake wear beyond limit',
    'Communication module failure',
  ];
  const severityCycle = ['critical', 'high', 'medium', 'low'];
  const reporters = [...officeUserRows, ...technicianUserRows];

  const defectSeeds = defectTitles.map((title, i) => ({
    organization_id: org.id,
    asset_id: assets[i % assets.length].id,
    reported_by: reporters[i % reporters.length].id,
    title,
    description: `${title}. Reported during routine operation.`,
    initial_diagnosis: null,
    severity: severityCycle[i % severityCycle.length],
    status: i < 12 ? 'open' : i < 14 ? 'closed' : 'merged',
  }));
  const defects = await knex('defects').insert(defectSeeds).returning('*');
  // Wire up the one "merged" defect to point at the first defect.
  await knex('defects').where({ id: defects[14].id }).update({ merged_into_defect_id: defects[0].id });

  // --- Suppliers & Parts (30) ---------------------------------------------
  const suppliers = await knex('suppliers')
    .insert(
      ['SkyParts Supply Co', 'Industrial Motion Supply', 'FieldTech Distributors', 'Precision Components Inc'].map((name) => ({
        organization_id: org.id,
        name,
        contact_name: 'Accounts Team',
        email: `orders@${name.toLowerCase().replace(/[^a-z]/g, '')}.test`,
      }))
    )
    .returning('*');

  const partCategories = ['battery', 'propeller', 'sensor', 'filter', 'belt', 'bearing', 'gasket', 'circuit_board', 'tire', 'hydraulic_hose'];
  const partSeeds = Array.from({ length: 30 }, (_, i) => {
    const category = partCategories[i % partCategories.length];
    return {
      organization_id: org.id,
      preferred_supplier_id: suppliers[i % suppliers.length].id,
      sku: `PART-${String(i + 1).padStart(4, '0')}`,
      name: `${category.replace('_', ' ')} - type ${Math.floor(i / partCategories.length) + 1}`,
      manufacturer: suppliers[i % suppliers.length].name,
      compatible_asset_types: [assetTypeNames[i % assetTypeNames.length]],
      unit_cost: (5 + (i % 10) * 12.5).toFixed(2),
    };
  });
  const parts = await knex('parts').insert(partSeeds).returning('*');

  await knex('inventory').insert(
    parts.map((part: any, i: number) => ({
      organization_id: org.id,
      part_id: part.id,
      location_id: locations[0].id, // Central Warehouse
      quantity_available: 10 + (i % 8) * 5,
      quantity_reserved: i % 5,
      reorder_threshold: 5,
      reorder_quantity: 20,
      lead_time_days: 7 + (i % 3) * 3,
    }))
  );

  // --- Maintenance cases + work orders in various states -------------------
  const caseSpecs = [
    { status: 'open', priority: 'high' },
    { status: 'assigned', priority: 'high' },
    { status: 'assigned', priority: 'medium' },
    { status: 'in_progress', priority: 'critical' },
    { status: 'inspection', priority: 'medium' },
    { status: 'completed', priority: 'low' },
    { status: 'on_hold', priority: 'medium' },
    { status: 'cancelled', priority: 'low' },
    { status: 'archived', priority: 'high' },
  ] as const;

  const caseSeeds = caseSpecs.map((spec, i) => ({
    organization_id: org.id,
    defect_id: defects[i].id,
    asset_id: defects[i].asset_id,
    case_number: `CASE-${String(i + 1).padStart(4, '0')}`,
    status: spec.status,
    priority: spec.priority,
    required_skills: [skillPool[i % skillPool.length]],
    assigned_technician_id: spec.status === 'open' ? null : technicians[i % technicians.length].id,
    created_by: supervisorUser.id,
    sla_due_at: addDays(3 + i),
    // Normally stamped by maintenance.service on the transition into 'completed'.
    // Seeded rows are inserted directly, so set it here — otherwise the dashboard's
    // avg_resolution_hours has nothing to average over.
    completed_at: spec.status === 'completed' ? addDays(-1) : null,
  }));
  const cases = await knex('maintenance_cases').insert(caseSeeds).returning('*');

  // Work order status mirrors the parent case's stage in the lifecycle.
  const workOrderPlan: Record<string, { woStatus: string; inspectionResult?: 'pass' | 'fail' | 'conditional' | null }> = {
    assigned: { woStatus: 'acknowledged' },
    in_progress: { woStatus: 'in_progress' },
    inspection: { woStatus: 'completed', inspectionResult: null },
    completed: { woStatus: 'completed', inspectionResult: 'pass' },
    on_hold: { woStatus: 'paused' },
    cancelled: { woStatus: 'cancelled' },
    archived: { woStatus: 'completed', inspectionResult: 'pass' },
  };

  for (let i = 0; i < cases.length; i++) {
    const c = cases[i];
    const plan = workOrderPlan[c.status as keyof typeof workOrderPlan];
    if (!plan) continue; // no work order yet for 'open' case

    const [workOrder] = await knex('work_orders')
      .insert({
        organization_id: org.id,
        maintenance_case_id: c.id,
        asset_id: c.asset_id,
        technician_id: c.assigned_technician_id,
        status: plan.woStatus,
        repair_procedure: `Follow standard repair procedure for case ${c.case_number}.`,
        estimated_duration_minutes: 90 + i * 15,
        actual_duration_minutes: ['completed', 'cancelled'].includes(plan.woStatus) ? 90 + i * 10 : null,
        acknowledged_at: plan.woStatus === 'assigned' ? null : addDays(-2),
        started_at: ['in_progress', 'paused', 'completed'].includes(plan.woStatus) ? addDays(-2) : null,
        completed_at: plan.woStatus === 'completed' ? addDays(-1) : null,
      })
      .returning('*');

    if ('inspectionResult' in plan) {
      await knex('inspections').insert({
        organization_id: org.id,
        work_order_id: workOrder.id,
        inspector_id: complianceUser.id,
        result: plan.inspectionResult,
        notes: plan.inspectionResult ? `Inspection ${plan.inspectionResult} for ${c.case_number}.` : null,
        signed_off_at: plan.inspectionResult ? addDays(-1) : null,
      });
    }
  }
}
