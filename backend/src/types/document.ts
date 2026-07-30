export type DocumentType = 'manual' | 'service_bulletin' | 'work_instruction' | 'safety_procedure' | 'other';

export interface DocumentRecord {
  id: string;
  organization_id: string;
  title: string;
  document_type: DocumentType | null;
  asset_type: string | null;
  tags: string[] | null;
  file_url: string;
  version: string;
  superseded_by_document_id: string | null;
  uploaded_by: string | null;
  content_text: string | null;
  manufacturer: string | null;
  model: string | null;
  file_size_bytes: number | null;
  mime_type: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface DocumentFileUpload {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}

export interface CreateDocumentInput {
  title: string;
  document_type: DocumentType;
  version: string;
  asset_type?: string;
  manufacturer?: string;
  model?: string;
  previous_version_id?: string;
  file: DocumentFileUpload;
}

export interface UpdateDocumentInput {
  title?: string;
  document_type?: DocumentType;
  asset_type?: string;
  manufacturer?: string;
  model?: string;
}

export interface ListDocumentsParams {
  organizationId: string;
  documentType?: DocumentType;
  assetType?: string;
  manufacturer?: string;
  model?: string;
  isSuperseded?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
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
