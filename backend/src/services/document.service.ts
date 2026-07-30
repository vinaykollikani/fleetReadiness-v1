import db from '../config/database';
import { getPresignedDownloadUrl, uploadPhoto } from '../config/s3';
import { AppError } from '../middleware/errorHandler';
import logger from '../utils/logger';
import { CreateDocumentInput, DocumentRecord, DocumentSearchResult, ListDocumentsParams, Pagination, UpdateDocumentInput } from '../types/document';
import { getClientIp } from '../utils/requestContext';

const log = logger.child({ module: 'document.service' });

const PRESIGNED_URL_TTL_SECONDS = 3600;
const MAX_VERSION_HISTORY_DEPTH = 10;

async function assertDocumentInOrganization(organizationId: string, documentId: string): Promise<DocumentRecord> {
  const document = await db('documents').where({ organization_id: organizationId, id: documentId }).first();
  if (!document) {
    throw new AppError('Document not found', 404);
  }
  return document;
}

export async function createDocument(organizationId: string, actorUserId: string, input: CreateDocumentInput): Promise<DocumentRecord> {
  if (input.previous_version_id) {
    await assertDocumentInOrganization(organizationId, input.previous_version_id);
  }

  const fileUrl = await uploadPhoto(organizationId, 'documents', input.file);

  const [document] = await db('documents')
    .insert({
      organization_id: organizationId,
      title: input.title,
      document_type: input.document_type,
      asset_type: input.asset_type ?? null,
      manufacturer: input.manufacturer ?? null,
      model: input.model ?? null,
      file_url: fileUrl,
      file_size_bytes: input.file.size,
      mime_type: input.file.mimetype,
      version: input.version,
      uploaded_by: actorUserId,
    })
    .returning('*');

  // The real schema tracks "superseded" as a forward-pointing FK (old row points at
  // its replacement), not the reverse "previous_version_id" pointer this input names —
  // so linking the two versions means updating the OLD row, not the new one.
  if (input.previous_version_id) {
    await db('documents').where({ id: input.previous_version_id }).update({ superseded_by_document_id: document.id, updated_at: new Date() });
  }

  await db('audit_log').insert({
    organization_id: organizationId,
    user_id: actorUserId,
    entity_type: 'document',
    ip_address: getClientIp() ?? null,
    entity_id: document.id,
    action: 'document_created',
    before_state: null,
    after_state: document,
  });

  log.info({ documentId: document.id, organizationId, version: document.version }, 'Document uploaded');

  return document;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyDocumentFilters(query: any, params: ListDocumentsParams) {
  query = query.where({ organization_id: params.organizationId });

  if (params.documentType) query = query.andWhere({ document_type: params.documentType });
  if (params.assetType) query = query.andWhere({ asset_type: params.assetType });
  if (params.manufacturer) query = query.andWhere({ manufacturer: params.manufacturer });
  if (params.model) query = query.andWhere({ model: params.model });

  const isSuperseded = params.isSuperseded ?? false;
  query = isSuperseded ? query.whereNotNull('superseded_by_document_id') : query.whereNull('superseded_by_document_id');

  if (params.search) {
    query = query.whereRaw("search_vector @@ plainto_tsquery('english', ?)", [params.search]);
  }

  return query;
}

export async function getDocuments(organizationId: string, filters: Omit<ListDocumentsParams, 'organizationId'> = {}) {
  const params: ListDocumentsParams = { ...filters, organizationId };
  const page = Math.max(params.page ?? 1, 1);
  const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);

  const countRow = await applyDocumentFilters(db('documents'), params).count({ count: '*' }).first();
  const total = Number(countRow?.count ?? 0);

  let dataQuery = applyDocumentFilters(db('documents'), params);
  dataQuery = params.search
    ? dataQuery.orderByRaw("ts_rank(search_vector, plainto_tsquery('english', ?)) DESC", [params.search])
    : dataQuery.orderBy('created_at', 'desc');

  const rows = await dataQuery.limit(limit).offset((page - 1) * limit);

  const pagination: Pagination = { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const uploaderIds = [...new Set(rows.map((row: any) => row.uploaded_by).filter(Boolean))] as string[];
  const uploaders = uploaderIds.length ? await db('users').whereIn('id', uploaderIds).select('id', 'first_name', 'last_name') : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const uploadersById = new Map(uploaders.map((u: any) => [u.id, u]));

  const data = rows.map((row: Record<string, unknown>) => ({
    ...row,
    uploader: row.uploaded_by ? uploadersById.get(row.uploaded_by as string) ?? null : null,
  }));

  return { data, pagination };
}

async function walkVersionHistory(organizationId: string, documentId: string): Promise<DocumentRecord[]> {
  const history: DocumentRecord[] = [];
  let currentId = documentId;

  for (let depth = 0; depth < MAX_VERSION_HISTORY_DEPTH; depth += 1) {
    const predecessor = await db('documents').where({ organization_id: organizationId, superseded_by_document_id: currentId }).first();
    if (!predecessor) break;
    history.push(predecessor);
    currentId = predecessor.id;
  }

  return history;
}

export async function getDocumentById(organizationId: string, actorUserId: string, documentId: string) {
  const document = await assertDocumentInOrganization(organizationId, documentId);

  const [presignedUrl, versionHistory] = await Promise.all([
    getPresignedDownloadUrl(document.file_url, PRESIGNED_URL_TTL_SECONDS),
    walkVersionHistory(organizationId, documentId),
  ]);

  await db('audit_log').insert({
    organization_id: organizationId,
    user_id: actorUserId,
    entity_type: 'document',
    ip_address: getClientIp() ?? null,
    entity_id: documentId,
    action: 'document_accessed',
    before_state: null,
    after_state: null,
  });

  return { ...document, presignedUrl, versionHistory };
}

export async function getDocumentDownloadUrl(organizationId: string, actorUserId: string, documentId: string): Promise<string> {
  const document = await assertDocumentInOrganization(organizationId, documentId);
  const presignedUrl = await getPresignedDownloadUrl(document.file_url, PRESIGNED_URL_TTL_SECONDS);

  await db('audit_log').insert({
    organization_id: organizationId,
    user_id: actorUserId,
    entity_type: 'document',
    ip_address: getClientIp() ?? null,
    entity_id: documentId,
    action: 'document_downloaded',
    before_state: null,
    after_state: null,
  });

  return presignedUrl;
}

export async function updateDocument(organizationId: string, actorUserId: string, documentId: string, input: UpdateDocumentInput): Promise<DocumentRecord> {
  const existing = await assertDocumentInOrganization(organizationId, documentId);

  const updatePayload: Record<string, unknown> = { updated_at: new Date() };
  if (input.title !== undefined) updatePayload.title = input.title;
  if (input.document_type !== undefined) updatePayload.document_type = input.document_type;
  if (input.asset_type !== undefined) updatePayload.asset_type = input.asset_type;
  if (input.manufacturer !== undefined) updatePayload.manufacturer = input.manufacturer;
  if (input.model !== undefined) updatePayload.model = input.model;

  // search_vector is a STORED generated column — Postgres recomputes it automatically
  // whenever title/manufacturer/model/document_type change, so there's nothing to do
  // here beyond the plain column update.
  const [updated] = await db('documents').where({ id: documentId }).update(updatePayload).returning('*');

  await db('audit_log').insert({
    organization_id: organizationId,
    user_id: actorUserId,
    entity_type: 'document',
    ip_address: getClientIp() ?? null,
    entity_id: documentId,
    action: 'document_updated',
    before_state: existing,
    after_state: updated,
  });

  log.info({ documentId, organizationId }, 'Document metadata updated');

  return updated;
}

export async function searchDocuments(organizationId: string, query: string, limit: number): Promise<DocumentSearchResult[]> {
  const rows = await db('documents')
    .where({ organization_id: organizationId })
    .whereNull('superseded_by_document_id')
    .whereRaw("search_vector @@ plainto_tsquery('english', ?)", [query])
    .select(
      'id',
      'title',
      'document_type',
      'asset_type',
      'manufacturer',
      'file_url',
      db.raw("ts_rank(search_vector, plainto_tsquery('english', ?)) as relevance_score", [query])
    )
    .orderByRaw("ts_rank(search_vector, plainto_tsquery('english', ?)) DESC", [query])
    .limit(limit);

  return rows.map((row: Record<string, unknown>) => ({
    ...row,
    relevance_score: Number(row.relevance_score),
  })) as DocumentSearchResult[];
}
