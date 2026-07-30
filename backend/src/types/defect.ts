export type DefectSeverity = 'critical' | 'high' | 'medium' | 'low';
export type DefectStatus = 'open' | 'merged' | 'closed';

export interface SeverityDisplay {
  code: DefectSeverity;
  color: string;
}

export interface Defect {
  id: string;
  organization_id: string;
  asset_id: string;
  reported_by: string | null;
  title: string;
  description: string | null;
  initial_diagnosis: string | null;
  severity: DefectSeverity;
  status: DefectStatus;
  merged_into_defect_id: string | null;
  photo_urls: string[];
  created_at: Date;
  updated_at: Date;
}

export interface DefectPhotoUpload {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}

export interface CreateDefectInput {
  asset_id: string;
  title: string;
  description?: string;
  initial_diagnosis?: string;
  severity: DefectSeverity;
  photos?: DefectPhotoUpload[];
}

export interface UpdateDefectInput {
  status?: DefectStatus;
  initial_diagnosis?: string;
  merged_into_defect_id?: string | null;
}

export interface ListDefectsParams {
  organizationId: string;
  page?: number;
  limit?: number;
  status?: DefectStatus;
  severity?: DefectSeverity;
  assetId?: string;
  reportedBy?: string;
  search?: string;
  sortBy?: 'created_at' | 'severity' | 'status';
  sortOrder?: 'asc' | 'desc';
}

export interface DefectReporterSummary {
  id: string;
  first_name: string;
  last_name: string;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
