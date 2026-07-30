import { Knex } from 'knex';
import db from '../config/database';
import { AppError } from '../middleware/errorHandler';
import logger from '../utils/logger';
import { createNotification } from './notification.service';
import {
  AdjustInput,
  ConsumeInput,
  CreatePartInput,
  InventoryRecord,
  ListInventoryParams,
  ListPartsParams,
  ListTransactionsParams,
  Pagination,
  Part,
  ReorderAlert,
  ReserveInput,
  StockStatus,
  deriveShortageSeverity,
  deriveStockStatus,
} from '../types/inventory';
import { getClientIp } from '../utils/requestContext';

const log = logger.child({ module: 'inventory.service' });

async function assertPartInOrganization(organizationId: string, partId: string): Promise<Part> {
  const part = await db('parts').where({ organization_id: organizationId, id: partId }).first();
  if (!part) {
    throw new AppError('Part not found', 404);
  }
  return part;
}

export async function createPart(organizationId: string, actorUserId: string, input: CreatePartInput): Promise<Part & { inventory: InventoryRecord | null }> {
  const existing = await db('parts').where({ organization_id: organizationId, part_number: input.part_number }).first();
  if (existing) {
    throw new AppError('A part with this part_number already exists in the organization', 409);
  }

  const [part] = await db('parts')
    .insert({
      organization_id: organizationId,
      part_number: input.part_number,
      // sku predates part_number and is still the DB's unique/required identifier —
      // default it to part_number when the caller doesn't supply one explicitly.
      sku: input.sku ?? input.part_number,
      name: input.name,
      category: input.category,
      description: input.description ?? null,
      manufacturer: input.manufacturer ?? null,
      preferred_supplier_id: input.supplier_id ?? null,
      unit_cost: input.unit_cost,
    })
    .returning('*');

  let inventory: InventoryRecord | null = null;
  if (input.location_id) {
    const [inventoryRow] = await db('inventory')
      .insert({
        organization_id: organizationId,
        part_id: part.id,
        location_id: input.location_id,
        quantity_available: 0,
        quantity_reserved: 0,
        quantity_damaged: 0,
        quantity_obsolete: 0,
        reorder_threshold: input.reorder_threshold ?? 0,
        reorder_quantity: input.reorder_quantity ?? 0,
        lead_time_days: input.lead_time_days ?? null,
      })
      .returning('*');
    inventory = inventoryRow;
  }

  await db('audit_log').insert({
    organization_id: organizationId,
    user_id: actorUserId,
    entity_type: 'part',
    ip_address: getClientIp() ?? null,
    entity_id: part.id,
    action: 'part_created',
    before_state: null,
    after_state: part,
  });

  log.info({ partId: part.id, organizationId, partNumber: part.part_number }, 'Part created');

  return { ...part, inventory };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyPartFilters(query: any, params: ListPartsParams) {
  query = query.where({ organization_id: params.organizationId });

  if (params.category) query = query.andWhere({ category: params.category });
  if (params.manufacturer) query = query.andWhere({ manufacturer: params.manufacturer });
  if (params.supplierId) query = query.andWhere({ preferred_supplier_id: params.supplierId });
  if (params.search) {
    const term = `%${params.search}%`;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    query = query.andWhere((builder: any) => {
      builder.whereILike('name', term).orWhereILike('sku', term).orWhereILike('part_number', term);
    });
  }
  // "low_stock" is answered per-location ("is this part running low at at least one
  // stocking location"), which is precise and pagination-safe, unlike an org-wide sum.
  if (params.lowStock) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let lowStockQuery: any = db('inventory').where({ organization_id: params.organizationId }).whereRaw('quantity_available <= reorder_threshold');
    if (params.locationId) lowStockQuery = lowStockQuery.andWhere({ location_id: params.locationId });
    query = query.whereIn('id', lowStockQuery.select('part_id'));
  }

  return query;
}

export async function getParts(organizationId: string, filters: Omit<ListPartsParams, 'organizationId'> = {}) {
  const params: ListPartsParams = { ...filters, organizationId };
  const page = Math.max(params.page ?? 1, 1);
  const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);

  const countRow = await applyPartFilters(db('parts'), params).count({ count: '*' }).first();
  const total = Number(countRow?.count ?? 0);

  const rows = await applyPartFilters(db('parts'), params)
    .orderBy('name', 'asc')
    .limit(limit)
    .offset((page - 1) * limit);

  const pagination: Pagination = { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const partIds = rows.map((row: any) => row.id) as string[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supplierIds = [...new Set(rows.map((row: any) => row.preferred_supplier_id).filter(Boolean))] as string[];

  const [inventoryRows, suppliers] = partIds.length
    ? await Promise.all([
        (() => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          let q: any = db('inventory').whereIn('part_id', partIds);
          if (params.locationId) q = q.andWhere({ location_id: params.locationId });
          return q;
        })(),
        supplierIds.length ? db('suppliers').whereIn('id', supplierIds).select('id', 'name') : Promise.resolve([]),
      ])
    : [[], []];

  // reorder_threshold/reorder_quantity/lead_time_days live on `inventory`, not
  // `parts` — a part can be stocked at multiple locations with different values,
  // so these are aggregated the same way as available/reserved (summed; lead time
  // takes the shortest of any stocking location, since that's the fastest a
  // reorder could realistically arrive).
  const quantitiesByPart = new Map<
    string,
    { available: number; reserved: number; threshold: number; reorderQuantity: number; leadTimeDays: number | null }
  >();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  inventoryRows.forEach((row: any) => {
    const current = quantitiesByPart.get(row.part_id) ?? { available: 0, reserved: 0, threshold: 0, reorderQuantity: 0, leadTimeDays: null };
    current.available += row.quantity_available;
    current.reserved += row.quantity_reserved;
    current.threshold += row.reorder_threshold;
    current.reorderQuantity += row.reorder_quantity;
    if (row.lead_time_days != null) {
      current.leadTimeDays = current.leadTimeDays == null ? row.lead_time_days : Math.min(current.leadTimeDays, row.lead_time_days);
    }
    quantitiesByPart.set(row.part_id, current);
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const suppliersById = new Map(suppliers.map((s: any) => [s.id, s]));

  const data = rows.map((row: Record<string, unknown>) => {
    const quantities = quantitiesByPart.get(row.id as string) ?? { available: 0, reserved: 0, threshold: 0, reorderQuantity: 0, leadTimeDays: null };
    return {
      ...row,
      quantity_available: quantities.available,
      quantity_reserved: quantities.reserved,
      reorder_threshold: quantities.threshold,
      reorder_quantity: quantities.reorderQuantity,
      lead_time_days: quantities.leadTimeDays,
      stock_status: deriveStockStatus(quantities.available, quantities.threshold),
      supplier: row.preferred_supplier_id ? suppliersById.get(row.preferred_supplier_id as string) ?? null : null,
    };
  });

  return { data, pagination };
}

export async function getPartById(organizationId: string, partId: string) {
  const part = await assertPartInOrganization(organizationId, partId);

  const [inventoryRows, supplier] = await Promise.all([
    db('inventory')
      .where({ organization_id: organizationId, part_id: partId })
      .join('locations', 'locations.id', 'inventory.location_id')
      .select('inventory.*', 'locations.name as location_name'),
    part.preferred_supplier_id ? db('suppliers').where({ id: part.preferred_supplier_id }).first() : Promise.resolve(null),
  ]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const inventoryIds = inventoryRows.map((row: any) => row.id) as string[];
  const recentTransactions = inventoryIds.length
    ? await db('inventory_transactions').whereIn('inventory_id', inventoryIds).orderBy('created_at', 'desc').limit(20)
    : [];

  const inventoryByLocation = inventoryRows.map((row: Record<string, unknown>) => ({
    ...row,
    stock_status: deriveStockStatus(row.quantity_available as number, row.reorder_threshold as number),
  }));

  // Same org-wide aggregate as getParts(), so callers don't have to sum
  // inventoryByLocation themselves for a single reorder_threshold/quantity figure.
  const reorderThreshold = inventoryRows.reduce((sum: number, row: Record<string, unknown>) => sum + (row.reorder_threshold as number), 0);
  const reorderQuantity = inventoryRows.reduce((sum: number, row: Record<string, unknown>) => sum + (row.reorder_quantity as number), 0);
  const leadTimeDays = inventoryRows.reduce((min: number | null, row: Record<string, unknown>) => {
    const value = row.lead_time_days as number | null;
    if (value == null) return min;
    return min == null ? value : Math.min(min, value);
  }, null as number | null);

  return {
    ...part,
    reorder_threshold: reorderThreshold,
    reorder_quantity: reorderQuantity,
    lead_time_days: leadTimeDays,
    inventoryByLocation,
    supplier: supplier ?? null,
    recentTransactions,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyInventoryFilters(query: any, params: ListInventoryParams) {
  query = query.where({ organization_id: params.organizationId });

  if (params.locationId) query = query.andWhere({ location_id: params.locationId });
  if (params.partId) query = query.andWhere({ part_id: params.partId });
  if (params.stockStatus === 'out_of_stock') {
    query = query.andWhere({ quantity_available: 0 });
  } else if (params.stockStatus === 'low_stock') {
    query = query.andWhere('quantity_available', '>', 0).andWhere('quantity_available', '<=', db.raw('reorder_threshold'));
  } else if (params.stockStatus === 'in_stock') {
    query = query.andWhere('quantity_available', '>', db.raw('reorder_threshold'));
  }

  return query;
}

export async function getInventory(organizationId: string, filters: Omit<ListInventoryParams, 'organizationId'> = {}) {
  const params: ListInventoryParams = { ...filters, organizationId };
  const page = Math.max(params.page ?? 1, 1);
  const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);

  const countRow = await applyInventoryFilters(db('inventory'), params).count({ count: '*' }).first();
  const total = Number(countRow?.count ?? 0);

  const rows = await applyInventoryFilters(db('inventory'), params)
    .orderBy('created_at', 'asc')
    .limit(limit)
    .offset((page - 1) * limit);

  const pagination: Pagination = { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const partIds = [...new Set(rows.map((row: any) => row.part_id))] as string[];
  const parts = partIds.length ? await db('parts').whereIn('id', partIds).select('id', 'name', 'part_number', 'category') : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const partsById = new Map(parts.map((p: any) => [p.id, p]));

  const data = rows.map((row: Record<string, unknown>) => {
    const available = row.quantity_available as number;
    const threshold = row.reorder_threshold as number;
    const reorderQuantity = row.reorder_quantity as number;
    return {
      ...row,
      part: partsById.get(row.part_id as string) ?? null,
      stock_status: deriveStockStatus(available, threshold),
      quantity_to_order: available <= threshold ? reorderQuantity : 0,
    };
  });

  return { data, pagination };
}

/** Notifies every fleet_manager/maintenance_supervisor/admin in the org when a
 * consume or adjust leaves stock at or below its reorder threshold. Runs inside the
 * same transaction as the mutation that triggered it. */
async function notifyLowStockIfNeeded(trx: Knex.Transaction, organizationId: string, updated: InventoryRecord): Promise<void> {
  if (updated.quantity_available > updated.reorder_threshold) {
    return;
  }

  const [part, managerRoles] = await Promise.all([
    trx('parts').where({ id: updated.part_id }).select('name', 'part_number').first(),
    trx('user_roles')
      .where({ organization_id: organizationId })
      .whereIn('role', ['fleet_manager', 'maintenance_supervisor', 'admin'])
      .select('user_id'),
  ]);

  const managerUserIds = [...new Set(managerRoles.map((row: { user_id: string }) => row.user_id))];

  await Promise.all(
    managerUserIds.map((managerUserId) =>
      createNotification(trx, {
        organizationId,
        userId: managerUserId,
        title: `Low stock alert: ${part?.name ?? 'Unknown part'}`,
        body: `${updated.quantity_available} units remaining (threshold: ${updated.reorder_threshold})`,
        type: 'low_stock',
        entityType: 'part',
        entityId: updated.part_id,
        lowStock: {
          partName: part?.name ?? 'Unknown part',
          partNumber: part?.part_number ?? null,
          quantityAvailable: updated.quantity_available,
          reorderThreshold: updated.reorder_threshold,
        },
      })
    )
  );
}

async function loadInventoryForUpdate(trx: Knex.Transaction, organizationId: string, partId: string, locationId: string): Promise<InventoryRecord> {
  const inventory = await trx('inventory').where({ organization_id: organizationId, part_id: partId, location_id: locationId }).forUpdate().first();
  if (!inventory) {
    throw new AppError('No inventory record for this part at the given location', 404);
  }
  return inventory;
}

export async function reservePart(organizationId: string, actorUserId: string, input: ReserveInput): Promise<InventoryRecord> {
  return db.transaction(async (trx) => {
    const inventory = await loadInventoryForUpdate(trx, organizationId, input.part_id, input.location_id);

    if (inventory.quantity_available < input.quantity) {
      throw new AppError(`Insufficient stock: ${inventory.quantity_available} available`, 400);
    }

    const [updated] = await trx('inventory')
      .where({ id: inventory.id })
      .update({
        quantity_available: inventory.quantity_available - input.quantity,
        quantity_reserved: inventory.quantity_reserved + input.quantity,
        updated_at: new Date(),
      })
      .returning('*');

    await trx('inventory_transactions').insert({
      organization_id: organizationId,
      inventory_id: inventory.id,
      work_order_id: input.work_order_id,
      transaction_type: 'reserve',
      quantity: input.quantity,
      created_by: actorUserId,
    });

    await trx('audit_log').insert({
      organization_id: organizationId,
      user_id: actorUserId,
      entity_type: 'inventory',
      ip_address: getClientIp() ?? null,
      entity_id: inventory.id,
      action: 'inventory_reserved',
      before_state: { quantity_available: inventory.quantity_available, quantity_reserved: inventory.quantity_reserved },
      after_state: { quantity_available: updated.quantity_available, quantity_reserved: updated.quantity_reserved },
    });

    log.info({ partId: input.part_id, organizationId, quantity: input.quantity }, 'Inventory reserved');

    return updated;
  });
}

export async function consumePart(organizationId: string, actorUserId: string, input: ConsumeInput): Promise<InventoryRecord> {
  return db.transaction(async (trx) => {
    const inventory = await loadInventoryForUpdate(trx, organizationId, input.part_id, input.location_id);

    let newReserved = inventory.quantity_reserved;
    let newAvailable = inventory.quantity_available;

    if (inventory.quantity_reserved >= input.quantity) {
      // Fully covered by an existing reservation — available was already decremented
      // when the reservation was made, so only the reserved balance moves.
      newReserved -= input.quantity;
    } else {
      const shortfall = input.quantity - inventory.quantity_reserved;
      if (inventory.quantity_available < shortfall) {
        throw new AppError(`Insufficient stock: ${inventory.quantity_reserved + inventory.quantity_available} available to consume`, 400);
      }
      newReserved = 0;
      newAvailable -= shortfall;
    }

    const [updated] = await trx('inventory')
      .where({ id: inventory.id })
      .update({ quantity_available: newAvailable, quantity_reserved: newReserved, updated_at: new Date() })
      .returning('*');

    await trx('inventory_transactions').insert({
      organization_id: organizationId,
      inventory_id: inventory.id,
      work_order_id: input.work_order_id,
      transaction_type: 'consume',
      quantity: input.quantity,
      created_by: actorUserId,
    });

    await trx('audit_log').insert({
      organization_id: organizationId,
      user_id: actorUserId,
      entity_type: 'inventory',
      ip_address: getClientIp() ?? null,
      entity_id: inventory.id,
      action: 'inventory_consumed',
      before_state: { quantity_available: inventory.quantity_available, quantity_reserved: inventory.quantity_reserved },
      after_state: { quantity_available: updated.quantity_available, quantity_reserved: updated.quantity_reserved },
    });

    log.info({ partId: input.part_id, organizationId, quantity: input.quantity }, 'Inventory consumed');

    await notifyLowStockIfNeeded(trx, organizationId, updated);

    return updated;
  });
}

export async function adjustInventory(organizationId: string, actorUserId: string, input: AdjustInput): Promise<InventoryRecord> {
  return db.transaction(async (trx) => {
    const inventory = await loadInventoryForUpdate(trx, organizationId, input.part_id, input.location_id);
    const before = {
      quantity_available: inventory.quantity_available,
      quantity_damaged: inventory.quantity_damaged,
      quantity_obsolete: inventory.quantity_obsolete,
    };

    const updatePayload: Record<string, number | Date> = { updated_at: new Date() };
    let transactionType: 'receive' | 'adjust' | 'damage' | 'dispose';

    switch (input.adjustment_type) {
      case 'add':
        updatePayload.quantity_available = inventory.quantity_available + input.quantity;
        transactionType = 'receive';
        break;
      case 'remove':
        if (inventory.quantity_available < input.quantity) {
          throw new AppError(`Insufficient stock: ${inventory.quantity_available} available`, 400);
        }
        updatePayload.quantity_available = inventory.quantity_available - input.quantity;
        transactionType = 'adjust';
        break;
      case 'damage':
        if (inventory.quantity_available < input.quantity) {
          throw new AppError(`Insufficient stock: ${inventory.quantity_available} available`, 400);
        }
        updatePayload.quantity_available = inventory.quantity_available - input.quantity;
        updatePayload.quantity_damaged = inventory.quantity_damaged + input.quantity;
        transactionType = 'damage';
        break;
      case 'dispose':
        // Disposal permanently writes off stock already marked damaged.
        if (inventory.quantity_damaged < input.quantity) {
          throw new AppError(`Insufficient damaged stock to dispose: ${inventory.quantity_damaged} damaged`, 400);
        }
        updatePayload.quantity_damaged = inventory.quantity_damaged - input.quantity;
        transactionType = 'dispose';
        break;
    }

    const [updated] = await trx('inventory').where({ id: inventory.id }).update(updatePayload).returning('*');

    await trx('inventory_transactions').insert({
      organization_id: organizationId,
      inventory_id: inventory.id,
      work_order_id: null,
      transaction_type: transactionType,
      quantity: input.quantity,
      notes: input.notes ?? null,
      created_by: actorUserId,
    });

    await trx('audit_log').insert({
      organization_id: organizationId,
      user_id: actorUserId,
      entity_type: 'inventory',
      ip_address: getClientIp() ?? null,
      entity_id: inventory.id,
      action: 'inventory_adjusted',
      before_state: before,
      after_state: {
        quantity_available: updated.quantity_available,
        quantity_damaged: updated.quantity_damaged,
        quantity_obsolete: updated.quantity_obsolete,
      },
    });

    log.info({ partId: input.part_id, organizationId, adjustmentType: input.adjustment_type, quantity: input.quantity }, 'Inventory adjusted');

    await notifyLowStockIfNeeded(trx, organizationId, updated);

    return updated;
  });
}

export async function getReorderAlerts(organizationId: string): Promise<ReorderAlert[]> {
  const rows = await db('inventory')
    .where({ organization_id: organizationId })
    .whereRaw('quantity_available <= reorder_threshold')
    .join('parts', 'parts.id', 'inventory.part_id')
    .select('inventory.*', 'parts.part_number', 'parts.name', 'parts.category', 'parts.preferred_supplier_id');

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supplierIds = [...new Set(rows.map((row: any) => row.preferred_supplier_id).filter(Boolean))] as string[];
  const suppliers = supplierIds.length ? await db('suppliers').whereIn('id', supplierIds).select('id', 'name') : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const suppliersById = new Map(suppliers.map((s: any) => [s.id, s]));

  const alerts: ReorderAlert[] = rows.map((row: Record<string, unknown>) => ({
    part_id: row.part_id as string,
    part_number: row.part_number as string | null,
    name: row.name as string,
    category: row.category as string | null,
    quantity_available: row.quantity_available as number,
    reorder_threshold: row.reorder_threshold as number,
    reorder_quantity: row.reorder_quantity as number,
    supplier_name: row.preferred_supplier_id ? suppliersById.get(row.preferred_supplier_id as string)?.name ?? null : null,
    lead_time_days: row.lead_time_days as number | null,
    suggested_order_quantity: row.reorder_quantity as number,
    shortage_severity: deriveShortageSeverity(row.quantity_available as number, row.reorder_threshold as number),
  }));

  // Most critical shortage first (lowest available/threshold ratio); a threshold of 0
  // can't divide meaningfully, so treat those as maximally critical (ratio 0).
  alerts.sort((a, b) => {
    const ratioA = a.reorder_threshold === 0 ? 0 : a.quantity_available / a.reorder_threshold;
    const ratioB = b.reorder_threshold === 0 ? 0 : b.quantity_available / b.reorder_threshold;
    return ratioA - ratioB;
  });

  return alerts;
}

export async function getTransactions(organizationId: string, filters: Omit<ListTransactionsParams, 'organizationId'> = {}) {
  const params: ListTransactionsParams = { ...filters, organizationId };
  const page = Math.max(params.page ?? 1, 1);
  const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let query: any = db('inventory_transactions').where({ organization_id: organizationId }).join('inventory', 'inventory.id', 'inventory_transactions.inventory_id');

  if (params.partId) query = query.andWhere({ 'inventory.part_id': params.partId });
  if (params.transactionType) query = query.andWhere({ transaction_type: params.transactionType });
  if (params.workOrderId) query = query.andWhere({ work_order_id: params.workOrderId });
  if (params.dateFrom) query = query.andWhere('inventory_transactions.created_at', '>=', params.dateFrom);
  if (params.dateTo) query = query.andWhere('inventory_transactions.created_at', '<=', params.dateTo);

  const countRow = await query.clone().count({ count: '*' }).first();
  const total = Number(countRow?.count ?? 0);

  const rows = await query
    .clone()
    .orderBy('inventory_transactions.created_at', 'desc')
    .limit(limit)
    .offset((page - 1) * limit)
    .select('inventory_transactions.*', 'inventory.part_id', 'inventory.location_id');

  const pagination: Pagination = { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const partIds = [...new Set(rows.map((row: any) => row.part_id))] as string[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const userIds = [...new Set(rows.map((row: any) => row.created_by).filter(Boolean))] as string[];

  const [parts, users] = await Promise.all([
    partIds.length ? db('parts').whereIn('id', partIds).select('id', 'name', 'part_number') : Promise.resolve([]),
    userIds.length ? db('users').whereIn('id', userIds).select('id', 'first_name', 'last_name') : Promise.resolve([]),
  ]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const partsById = new Map(parts.map((p: any) => [p.id, p]));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const usersById = new Map(users.map((u: any) => [u.id, u]));

  const data = rows.map((row: Record<string, unknown>) => ({
    ...row,
    part: partsById.get(row.part_id as string) ?? null,
    createdBy: row.created_by ? usersById.get(row.created_by as string) ?? null : null,
  }));

  return { data, pagination };
}

export type { StockStatus };
