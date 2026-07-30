export type AssetStatus = 'new' | 'active' | 'maintenance' | 'retired';
export type AssetType = 'drone' | 'vehicle' | 'generator' | 'comms' | 'other';

export interface AssetReadiness {
  code: 'ready' | 'caution' | 'down';
  color: string;
}

export interface AssetLocation {
  id: string;
  name: string;
}

export interface Asset {
  id: string;
  code: string;
  name: string;
  asset_type: string;
  status: AssetStatus;
  readiness: AssetReadiness;
  manufacturer?: string | null;
  location_id?: string | null;
  created_at?: string;
}

export interface AssetListResponse {
  data: Asset[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface AssetListFilters {
  page?: number;
  limit?: number;
  status?: AssetStatus;
  assetType?: AssetType;
  manufacturer?: string;
  locationId?: string;
  search?: string;
  sortBy?: 'created_at' | 'name' | 'status';
  sortOrder?: 'asc' | 'desc';
}

export interface AssetComponent {
  id: string;
  code: string;
  name: string;
  asset_type: string;
  status: AssetStatus;
}

export interface AssetDetail extends Asset {
  serial_number: string | null;
  manufacturer: string | null;
  model: string | null;
  location_id: string | null;
  metadata: Record<string, unknown> | null;
  photo_url: string | null;
  purchased_at: string | null;
  warranty_expires_at: string | null;
  created_at: string;
  updated_at: string;
  components: AssetComponent[];
}

export interface AssetLifecycleEvent {
  id: string;
  action: string;
  before_state: unknown;
  after_state: unknown;
  created_at: string;
  performed_by: { id: string; first_name: string; last_name: string; email: string } | null;
}

export interface CreateAssetPayload {
  code: string;
  name: string;
  asset_type: AssetType;
  serial_number?: string;
  manufacturer?: string;
  model?: string;
  location_id?: string;
  status?: AssetStatus;
  purchased_at?: string;
  warranty_expires_at?: string;
  metadata?: Record<string, unknown>;
}

export interface UpdateAssetPayload {
  name?: string;
  asset_type?: AssetType;
  serial_number?: string;
  manufacturer?: string;
  model?: string;
  location_id?: string;
  status?: AssetStatus;
  photo_url?: string;
  purchased_at?: string;
  warranty_expires_at?: string;
  metadata?: Record<string, unknown>;
}
