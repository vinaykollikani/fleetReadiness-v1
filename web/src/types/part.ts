export type StockStatus = 'out_of_stock' | 'low_stock' | 'in_stock';
export type ShortageSeverity = 'out_of_stock' | 'critical' | 'low';
export type AdjustmentType = 'add' | 'remove' | 'damage' | 'dispose';

export interface PartSupplier {
  id: string;
  name: string;
}

export interface PartListItem {
  id: string;
  part_number: string | null;
  sku: string;
  name: string;
  category: string | null;
  description: string | null;
  manufacturer: string | null;
  unit_cost: string | number | null;
  preferred_supplier_id: string | null;
  quantity_available: number;
  quantity_reserved: number;
  reorder_threshold: number;
  reorder_quantity: number;
  lead_time_days: number | null;
  stock_status: StockStatus;
  supplier: PartSupplier | null;
  created_at: string;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PartListResponse {
  data: PartListItem[];
  pagination: Pagination;
}

export interface PartListFilters {
  page?: number;
  limit?: number;
  category?: string;
  manufacturer?: string;
  supplier_id?: string;
  location_id?: string;
  low_stock?: boolean;
  search?: string;
}

export interface CreatePartPayload {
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

export interface InventoryPartSummary {
  id: string;
  name: string;
  part_number: string | null;
  category: string | null;
}

export interface InventoryRow {
  id: string;
  part_id: string;
  location_id: string;
  location_name?: string;
  quantity_available: number;
  quantity_reserved: number;
  quantity_damaged: number;
  quantity_obsolete: number;
  reorder_threshold: number;
  reorder_quantity: number;
  stock_status: StockStatus;
  part: InventoryPartSummary | null;
  quantity_to_order: number;
}

export interface InventoryListResponse {
  data: InventoryRow[];
  pagination: Pagination;
}

export interface InventoryListFilters {
  page?: number;
  limit?: number;
  location_id?: string;
  part_id?: string;
  stock_status?: StockStatus;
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

export interface AdjustInventoryPayload {
  part_id: string;
  quantity: number;
  adjustment_type: AdjustmentType;
  notes?: string;
  location_id: string;
}
