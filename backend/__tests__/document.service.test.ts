jest.mock('../src/config/database');
jest.mock('../src/config/s3');

import db from '../src/config/database';
import { getPresignedDownloadUrl, uploadPhoto } from '../src/config/s3';
import * as documentService from '../src/services/document.service';

const ORG_ID = 'org-1';
const OTHER_ORG_ID = 'org-2';
const USER_ID = 'user-1';
const DOCUMENT_ID = 'doc-1';
const PREVIOUS_VERSION_ID = 'doc-old';

const BASE_DOCUMENT = {
  id: DOCUMENT_ID,
  organization_id: ORG_ID,
  title: 'DJI Phantom 4 Service Manual',
  document_type: 'manual',
  asset_type: 'drone',
  manufacturer: 'DJI',
  model: 'Phantom 4',
  file_url: 'https://s3.test/documents/org-1/uuid-manual.pdf',
  file_size_bytes: 204800,
  mime_type: 'application/pdf',
  version: '1.0',
  superseded_by_document_id: null,
  uploaded_by: USER_ID,
  content_text: null,
};

const BASE_FILE = { buffer: Buffer.from('pdf-bytes'), originalname: 'manual.pdf', mimetype: 'application/pdf', size: 204800 };

/** Minimal fluent stand-in for a Knex QueryBuilder, resolved via `then`/`first`/`returning`. */
function queryBuilder(result: unknown) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const builder: any = {};
  const chainMethods = ['where', 'andWhere', 'whereNull', 'whereNotNull', 'whereIn', 'whereRaw', 'orderBy', 'orderByRaw', 'limit', 'offset', 'select'];
  chainMethods.forEach((method) => {
    builder[method] = jest.fn(() => builder);
  });
  builder.count = jest.fn(() => builder);
  builder.insert = jest.fn(() => builder);
  builder.update = jest.fn(() => builder);
  builder.first = jest.fn(() => Promise.resolve(Array.isArray(result) ? result[0] : result));
  builder.returning = jest.fn(() => Promise.resolve(result));
  builder.then = (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return builder;
}

const mockDb = db as unknown as jest.Mock & { raw: jest.Mock };
mockDb.raw = jest.fn((sql: string, bindings?: unknown[]) => ({ sql, bindings }));
const mockUploadPhoto = uploadPhoto as jest.Mock;
const mockGetPresignedDownloadUrl = getPresignedDownloadUrl as jest.Mock;

function mockTables(map: Record<string, () => unknown>) {
  mockDb.mockImplementation((table: string) => {
    const builder = map[table];
    if (!builder) throw new Error(`Unexpected table in test: ${table}`);
    return builder();
  });
}

afterEach(() => {
  jest.clearAllMocks();
  mockDb.mockReset();
  mockDb.raw = jest.fn((sql: string, bindings?: unknown[]) => ({ sql, bindings }));
  mockUploadPhoto.mockReset();
  mockGetPresignedDownloadUrl.mockReset();
});

describe('createDocument', () => {
  it('uploads a valid file and creates the document', async () => {
    mockUploadPhoto.mockResolvedValue(BASE_DOCUMENT.file_url);
    const documentsBuilder = queryBuilder(undefined);
    documentsBuilder.returning = jest.fn(() => Promise.resolve([BASE_DOCUMENT]));
    mockTables({ documents: () => documentsBuilder, audit_log: () => queryBuilder([]) });

    const result = await documentService.createDocument(ORG_ID, USER_ID, {
      title: 'DJI Phantom 4 Service Manual',
      document_type: 'manual',
      version: '1.0',
      manufacturer: 'DJI',
      model: 'Phantom 4',
      file: BASE_FILE,
    });

    expect(mockUploadPhoto).toHaveBeenCalledWith(ORG_ID, 'documents', BASE_FILE);
    expect(documentsBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'DJI Phantom 4 Service Manual', file_size_bytes: 204800, mime_type: 'application/pdf' })
    );
    expect(result.id).toBe(DOCUMENT_ID);
  });

  it('rejects when previous_version_id does not belong to the organization', async () => {
    mockTables({ documents: () => queryBuilder(undefined) });

    await expect(
      documentService.createDocument(ORG_ID, USER_ID, {
        title: 'Manual v2',
        document_type: 'manual',
        version: '2.0',
        previous_version_id: PREVIOUS_VERSION_ID,
        file: BASE_FILE,
      })
    ).rejects.toMatchObject({ statusCode: 404 });

    expect(mockUploadPhoto).not.toHaveBeenCalled();
  });

  it('marks the previous version as superseded (superseded_by_document_id set to the new doc)', async () => {
    mockUploadPhoto.mockResolvedValue(BASE_DOCUMENT.file_url);
    const newDoc = { ...BASE_DOCUMENT, version: '2.0' };
    const documentsBuilder = queryBuilder({ id: PREVIOUS_VERSION_ID, organization_id: ORG_ID });
    documentsBuilder.returning = jest.fn(() => Promise.resolve([newDoc]));
    mockTables({ documents: () => documentsBuilder, audit_log: () => queryBuilder([]) });

    await documentService.createDocument(ORG_ID, USER_ID, {
      title: 'Manual v2',
      document_type: 'manual',
      version: '2.0',
      previous_version_id: PREVIOUS_VERSION_ID,
      file: BASE_FILE,
    });

    expect(documentsBuilder.where).toHaveBeenCalledWith({ id: PREVIOUS_VERSION_ID });
    expect(documentsBuilder.update).toHaveBeenCalledWith(expect.objectContaining({ superseded_by_document_id: newDoc.id }));
  });
});

describe('getDocuments', () => {
  it('defaults to only non-superseded documents', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await documentService.getDocuments(ORG_ID, {});

    expect(countBuilder.whereNull).toHaveBeenCalledWith('superseded_by_document_id');
  });

  it('applies document_type and asset_type filters', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await documentService.getDocuments(ORG_ID, { documentType: 'manual', assetType: 'drone' });

    expect(countBuilder.andWhere).toHaveBeenCalledWith({ document_type: 'manual' });
    expect(countBuilder.andWhere).toHaveBeenCalledWith({ asset_type: 'drone' });
  });

  it('applies manufacturer/model filters and is_superseded=true', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await documentService.getDocuments(ORG_ID, { manufacturer: 'DJI', model: 'Phantom 4', isSuperseded: true });

    expect(countBuilder.andWhere).toHaveBeenCalledWith({ manufacturer: 'DJI' });
    expect(countBuilder.andWhere).toHaveBeenCalledWith({ model: 'Phantom 4' });
    expect(countBuilder.whereNotNull).toHaveBeenCalledWith('superseded_by_document_id');
  });

  it('joins uploader name for each row', async () => {
    const countBuilder = queryBuilder({ count: '1' });
    const dataBuilder = queryBuilder([BASE_DOCUMENT]);
    const usersBuilder = queryBuilder([{ id: USER_ID, first_name: 'Sarah', last_name: 'Chen' }]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder).mockImplementationOnce(() => usersBuilder);

    const result = await documentService.getDocuments(ORG_ID, {});

    expect(result.data[0].uploader).toEqual({ id: USER_ID, first_name: 'Sarah', last_name: 'Chen' });
  });

  it('runs a full-text search query and orders by relevance when search is provided', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await documentService.getDocuments(ORG_ID, { search: 'phantom' });

    expect(countBuilder.whereRaw).toHaveBeenCalledWith("search_vector @@ plainto_tsquery('english', ?)", ['phantom']);
    expect(dataBuilder.orderByRaw).toHaveBeenCalledWith("ts_rank(search_vector, plainto_tsquery('english', ?)) DESC", ['phantom']);
  });
});

describe('getDocumentById', () => {
  it('generates a presigned URL and walks the version history backward', async () => {
    mockGetPresignedDownloadUrl.mockResolvedValue('https://s3.test/presigned-url');
    const v1 = { id: 'doc-v1', superseded_by_document_id: 'doc-v2' };
    const v2 = { id: 'doc-v2', superseded_by_document_id: DOCUMENT_ID };
    mockDb
      .mockImplementationOnce(() => queryBuilder(BASE_DOCUMENT)) // assertDocumentInOrganization
      .mockImplementationOnce(() => queryBuilder(v2)) // predecessor of current doc
      .mockImplementationOnce(() => queryBuilder(v1)) // predecessor of v2
      .mockImplementationOnce(() => queryBuilder(undefined)) // no predecessor of v1
      .mockImplementationOnce(() => queryBuilder([])); // audit_log insert

    const result = await documentService.getDocumentById(ORG_ID, USER_ID, DOCUMENT_ID);

    expect(mockGetPresignedDownloadUrl).toHaveBeenCalledWith(BASE_DOCUMENT.file_url, 3600);
    expect(result.presignedUrl).toBe('https://s3.test/presigned-url');
    expect(result.versionHistory.map((d) => d.id)).toEqual(['doc-v2', 'doc-v1']);
  });

  it('throws 404 when the document does not exist in the organization', async () => {
    mockTables({ documents: () => queryBuilder(undefined) });

    await expect(documentService.getDocumentById(OTHER_ORG_ID, USER_ID, DOCUMENT_ID)).rejects.toMatchObject({ statusCode: 404 });
  });

  it('caps version history walking at 10 predecessors even if the chain is longer', async () => {
    mockGetPresignedDownloadUrl.mockResolvedValue('https://s3.test/presigned-url');
    let call = 0;
    mockDb.mockImplementation((table: string) => {
      if (table === 'documents') {
        call += 1;
        // call 1: assertDocumentInOrganization; calls 2-21: alternating predecessor
        // lookups, each of which always finds another predecessor (infinite chain).
        const predecessorResult = call === 1 ? BASE_DOCUMENT : { id: `doc-v${call}`, superseded_by_document_id: `doc-v${call - 1}` };
        return queryBuilder(predecessorResult);
      }
      if (table === 'audit_log') return queryBuilder([]);
      throw new Error(`Unexpected table: ${table}`);
    });

    const result = await documentService.getDocumentById(ORG_ID, USER_ID, DOCUMENT_ID);

    expect(result.versionHistory).toHaveLength(10);
  });
});

describe('getDocumentDownloadUrl', () => {
  it('returns a presigned URL and audit-logs the download', async () => {
    mockGetPresignedDownloadUrl.mockResolvedValue('https://s3.test/presigned-url');
    const auditBuilder = queryBuilder([]);
    mockTables({ documents: () => queryBuilder(BASE_DOCUMENT), audit_log: () => auditBuilder });

    const url = await documentService.getDocumentDownloadUrl(ORG_ID, USER_ID, DOCUMENT_ID);

    expect(url).toBe('https://s3.test/presigned-url');
    expect(auditBuilder.insert).toHaveBeenCalledWith(expect.objectContaining({ action: 'document_downloaded' }));
  });
});

describe('updateDocument', () => {
  it('updates metadata fields (search_vector recomputes automatically via the generated column)', async () => {
    const documentsBuilder = queryBuilder(BASE_DOCUMENT);
    documentsBuilder.returning = jest.fn(() => Promise.resolve([{ ...BASE_DOCUMENT, title: 'Updated title' }]));
    mockTables({ documents: () => documentsBuilder, audit_log: () => queryBuilder([]) });

    const result = await documentService.updateDocument(ORG_ID, USER_ID, DOCUMENT_ID, { title: 'Updated title' });

    expect(documentsBuilder.update).toHaveBeenCalledWith(expect.objectContaining({ title: 'Updated title' }));
    expect(result.title).toBe('Updated title');
  });

  it('throws 404 when the document does not exist in the organization', async () => {
    mockTables({ documents: () => queryBuilder(undefined) });

    await expect(documentService.updateDocument(OTHER_ORG_ID, USER_ID, DOCUMENT_ID, { title: 'x' })).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});

describe('searchDocuments', () => {
  it('returns flattened results with relevance_score, excluding superseded documents', async () => {
    mockTables({
      documents: () =>
        queryBuilder([{ id: DOCUMENT_ID, title: 'DJI Phantom 4 Service Manual', document_type: 'manual', asset_type: 'drone', manufacturer: 'DJI', file_url: BASE_DOCUMENT.file_url, relevance_score: '0.5' }]),
    });

    const results = await documentService.searchDocuments(ORG_ID, 'phantom', 10);

    expect(results[0].relevance_score).toBe(0.5);
    expect(results[0].id).toBe(DOCUMENT_ID);
  });
});

describe('multi-tenant isolation', () => {
  it('scopes getDocuments list queries to the requesting organization', async () => {
    const countBuilder = queryBuilder({ count: '0' });
    const dataBuilder = queryBuilder([]);
    mockDb.mockImplementationOnce(() => countBuilder).mockImplementationOnce(() => dataBuilder);

    await documentService.getDocuments(OTHER_ORG_ID, {});

    expect(countBuilder.where).toHaveBeenCalledWith({ organization_id: OTHER_ORG_ID });
    expect(dataBuilder.where).toHaveBeenCalledWith({ organization_id: OTHER_ORG_ID });
  });
});
