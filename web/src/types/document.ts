export type DocumentType = 'manual' | 'service_bulletin' | 'work_instruction' | 'safety_procedure' | 'other';

export interface DocumentRecord {
  id: string;
  title: string;
  document_type: DocumentType | null;
  asset_type: string | null;
  manufacturer: string | null;
  model: string | null;
  file_url: string;
  version: string;
  superseded_by_document_id: string | null;
  uploaded_by: string | null;
  file_size_bytes: number | null;
  mime_type: string | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentUploader {
  id: string;
  first_name: string;
  last_name: string;
}

export interface DocumentListItem extends DocumentRecord {
  uploader: DocumentUploader | null;
}

export interface DocumentDetail extends DocumentRecord {
  presignedUrl: string;
  versionHistory: DocumentRecord[];
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface DocumentListResponse {
  data: DocumentListItem[];
  pagination: Pagination;
}

export interface DocumentListFilters {
  page?: number;
  limit?: number;
  document_type?: DocumentType;
  asset_type?: string;
  manufacturer?: string;
  model?: string;
  is_superseded?: boolean;
  search?: string;
}

export interface DocumentSearchResult {
  id: string;
  title: string;
  document_type: DocumentType | null;
  asset_type: string | null;
  manufacturer: string | null;
  relevance_score: number;
  file_url: string;
}

export interface CreateDocumentPayload {
  file: File;
  title: string;
  document_type: DocumentType;
  version: string;
  asset_type?: string;
  manufacturer?: string;
  model?: string;
  previous_version_id?: string;
}

export interface UpdateDocumentPayload {
  title?: string;
  document_type?: DocumentType;
  asset_type?: string;
  manufacturer?: string;
  model?: string;
}
