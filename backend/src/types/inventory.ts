export type StockStatus = 'out_of_stock' | 'low_stock' | 'in_stock';
export type ShortageSeverity = 'out_of_stock' | 'critical' | 'low';
export type AdjustmentType = 'add' | 'remove' | 'damage' | 'dispose';
export type TransactionType = 'receive' | 'reserve' | 'consume' | 'return' | 'adjust' | 'damage' | 'dispose';

export interface Part {
  id: string;
  organization_id: string;
  preferred_supplier_id: string | null;
  sku: string;
  part_number: string | null;
  name: string;
  category: string | null;
  description: string | null;
  manufacturer: string | null;
  compatible_asset_types: string[] | null;
  unit_cost: string | number | null;
  created_at: Date;
  updated_at: Date;
}

export interface InventoryRecord {
  id: string;
  organization_id: string;
  part_id: string;
  location_id: string;
  quantity_available: number;
  quantity_reserved: number;
  quantity_damaged: number;
  quantity_obsolete: number;
  reorder_threshold: number;
  reorder_quantity: number;
  lead_time_days: number | null;
  created_at: Date;
  updated_at: Date;
}

export function deriveStockStatus(quantityAvailable: number, reorderThreshold: number): StockStatus {
  if (quantityAvailable === 0) return 'out_of_stock';
  if (quantityAvailable <= reorderThreshold) return 'low_stock';
  return 'in_stock';
}

export function deriveShortageSeverity(quantityAvailable: number, reorderThreshold: number): ShortageSeverity {
  if (quantityAvailable === 0) return 'out_of_stock';
  if (quantityAvailable < reorderThreshold / 2) return 'critical';
  return 'low';
}

/** location_id required — inventory rows are always tenant + location scoped. */
export interface CreatePartInput {
  part_number: string;
  name: string;
  category: string;
  manufacturer?: string;
  unit_cost: number;
  reorder_threshold?: number;
  reorder_quantity?: number;
  sku?: string;
  description?: string;
  supplier_id?: string;
  lead_time_days?: number;
  location_id?: string;
}

export interface ListPartsParams {
  organizationId: string;
  category?: string;
  manufacturer?: string;
  supplierId?: string;
  locationId?: string;
  lowStock?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}

export interface ListInventoryParams {
  organizationId: string;
  locationId?: string;
  partId?: string;
  stockStatus?: StockStatus;
  page?: number;
  limit?: number;
}

export interface ReserveInput {
  part_id: string;
  quantity: number;
  work_order_id: string;
  location_id: string;
}

export interface ConsumeInput {
  part_id: string;
  quantity: number;
  work_order_id: string;
  location_id: string;
}

export interface AdjustInput {
  part_id: string;
  quantity: number;
  adjustment_type: AdjustmentType;
  notes?: string;
  location_id: string;
}

export interface ListTransactionsParams {
  organizationId: string;
  partId?: string;
  transactionType?: TransactionType;
  workOrderId?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}

export interface ReorderAlert {
  part_id: string;
  part_number: string | null;
  name: string;
  category: string | null;
  quantity_available: number;
  reorder_threshold: number;
  reorder_quantity: number;
  supplier_name: string | null;
  lead_time_days: number | null;
  suggested_order_quantity: number;
  shortage_severity: ShortageSeverity;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
