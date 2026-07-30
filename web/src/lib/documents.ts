import type { DocumentType } from '@/types/document';

export const DOCUMENT_TYPE_META: Record<DocumentType, string> = {
  manual: 'Manual',
  service_bulletin: 'Service Bulletin',
  work_instruction: 'Work Instruction',
  safety_procedure: 'Safety Procedure',
  other: 'Other',
};

export const DOCUMENT_TYPE_OPTIONS: DocumentType[] = ['manual', 'service_bulletin', 'work_instruction', 'safety_procedure', 'other'];

export function documentTypeIcon(mimeType: string | null): string {
  if (!mimeType) return '📄';
  if (mimeType === 'application/pdf') return '📕';
  if (mimeType.includes('word')) return '📘';
  if (mimeType === 'text/plain') return '📃';
  return '📄';
}

export function formatFileSize(bytes: number | null): string {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
