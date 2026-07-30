import { defectApi } from './defectApi';
import { ApiError } from './api';

const ACCESS_TOKEN = 'test-token';

function mockFetchOnce(body: unknown, status = 200) {
  (global.fetch as jest.Mock).mockResolvedValueOnce({
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    json: async () => body,
  });
}

beforeEach(() => {
  global.fetch = jest.fn();
});

afterEach(() => {
  jest.resetAllMocks();
});

describe('defectApi.list', () => {
  it('builds a query string from filters and returns the raw {data, pagination} shape', async () => {
    const listResponse = { data: [{ id: 'defect-1' }], pagination: { page: 1, limit: 20, total: 1, totalPages: 1 } };
    mockFetchOnce(listResponse);

    const result = await defectApi.list(ACCESS_TOKEN, { status: 'open', severity: 'critical', page: 2 });

    const [url, options] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toContain('/v1/defects?');
    expect(url).toContain('status=open');
    expect(url).toContain('severity=critical');
    expect(url).toContain('page=2');
    expect(options.headers.Authorization).toBe(`Bearer ${ACCESS_TOKEN}`);
    expect(result).toEqual(listResponse);
  });

  it('omits undefined/empty filters from the query string', async () => {
    mockFetchOnce({ data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } });

    await defectApi.list(ACCESS_TOKEN, { search: '', assetId: undefined });

    const [url] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toBe('http://localhost:3000/api/v1/defects');
  });
});

describe('defectApi.create', () => {
  it('sends a multipart FormData body with asset_id, title, severity, and photo files', async () => {
    mockFetchOnce({ data: { id: 'defect-1' } });

    const photo = new File(['x'], 'photo.jpg', { type: 'image/jpeg' });
    await defectApi.create(ACCESS_TOKEN, {
      asset_id: 'asset-1',
      title: 'Cracked propeller',
      description: 'Visible crack',
      severity: 'high',
      photos: [photo],
    });

    const [url, options] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toBe('http://localhost:3000/api/v1/defects');
    expect(options.method).toBe('POST');
    // Content-Type must NOT be set manually for FormData — the browser needs to add its own multipart boundary.
    expect(options.headers['Content-Type']).toBeUndefined();

    const body = options.body as FormData;
    expect(body.get('asset_id')).toBe('asset-1');
    expect(body.get('title')).toBe('Cracked propeller');
    expect(body.get('severity')).toBe('high');
    expect(body.getAll('photos')).toEqual([photo]);
  });

  it('omits the description field entirely when not provided', async () => {
    mockFetchOnce({ data: { id: 'defect-1' } });

    await defectApi.create(ACCESS_TOKEN, { asset_id: 'asset-1', title: 'Title', severity: 'low' });

    const [, options] = (global.fetch as jest.Mock).mock.calls[0];
    const body = options.body as FormData;
    expect(body.get('description')).toBeNull();
  });
});

describe('defectApi.update', () => {
  it('PATCHes the status/notes as a JSON body', async () => {
    mockFetchOnce({ data: { id: 'defect-1', status: 'closed' } });

    const result = await defectApi.update(ACCESS_TOKEN, 'defect-1', { status: 'closed', initial_diagnosis: 'Fixed' });

    const [url, options] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toBe('http://localhost:3000/api/v1/defects/defect-1');
    expect(options.method).toBe('PATCH');
    expect(JSON.parse(options.body)).toEqual({ status: 'closed', initial_diagnosis: 'Fixed' });
    expect(result).toEqual({ id: 'defect-1', status: 'closed' });
  });
});

describe('defectApi.linkCase', () => {
  it('POSTs the case_id and unwraps the { data } envelope', async () => {
    const linked = { id: 'defect-1', case: { id: 'case-1', case_number: 'CASE-0001', status: 'open' } };
    mockFetchOnce({ data: linked });

    const result = await defectApi.linkCase(ACCESS_TOKEN, 'defect-1', 'case-1');

    const [url, options] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toBe('http://localhost:3000/api/v1/defects/defect-1/case');
    expect(JSON.parse(options.body)).toEqual({ case_id: 'case-1' });
    expect(result).toEqual(linked);
  });
});

describe('error handling', () => {
  it('throws an ApiError with the server message on a non-2xx response', async () => {
    mockFetchOnce({ error: 'Asset not found' }, 404);
    mockFetchOnce({ error: 'Asset not found' }, 404);

    await expect(defectApi.getById(ACCESS_TOKEN, 'missing')).rejects.toMatchObject({
      message: 'Asset not found',
      status: 404,
    });
    await expect(defectApi.getById(ACCESS_TOKEN, 'missing')).rejects.toBeInstanceOf(ApiError);
  });
});
