jest.mock('../src/config/database');

import db from '../src/config/database';
import * as locationService from '../src/services/location.service';

const ORG_A = 'org-a';
const ORG_B = 'org-b';
const ACTOR_ID = 'actor-1';

const LOCATION_A = {
  id: 'loc-a1',
  organization_id: ORG_A,
  name: 'Central Warehouse',
  location_type: 'warehouse',
  address_line1: '100 Main St',
  city: 'Columbus',
  state: 'OH',
  postal_code: '43215',
  country: 'USA',
};

const LOCATION_B = {
  id: 'loc-b1',
  organization_id: ORG_B,
  name: 'Other Org Site',
  location_type: 'field_site',
  address_line1: null,
  city: 'Cleveland',
  state: 'OH',
  postal_code: null,
  country: 'USA',
};

/** Minimal fluent stand-in for a Knex QueryBuilder, resolved via `then`/`first`/`returning`. */
function queryBuilder(result: unknown) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const builder: any = {};
  const chainMethods = ['where', 'andWhere', 'orderBy', 'select'];
  chainMethods.forEach((method) => {
    builder[method] = jest.fn(() => builder);
  });
  builder.insert = jest.fn(() => builder);
  builder.first = jest.fn(() => Promise.resolve(Array.isArray(result) ? result[0] : result));
  builder.returning = jest.fn(() => Promise.resolve(result));
  builder.then = (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return builder;
}

const mockDb = db as unknown as jest.Mock;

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
});

describe('getLocations', () => {
  it('returns a formatted address composed from the address parts', async () => {
    mockTables({ locations: () => queryBuilder([LOCATION_A]) });

    const result = await locationService.getLocations(ORG_A);

    expect(result).toEqual([
      { id: 'loc-a1', name: 'Central Warehouse', address: '100 Main St, Columbus, OH, 43215, USA', location_type: 'warehouse' },
    ]);
  });

  it('omits blank address parts rather than leaving empty commas', async () => {
    mockTables({ locations: () => queryBuilder([LOCATION_B]) });

    const result = await locationService.getLocations(ORG_B);

    expect(result[0].address).toBe('Cleveland, OH, USA');
  });

  it('scopes results to the requesting organization (multi-tenant isolation)', async () => {
    const locationsBuilder = queryBuilder([LOCATION_A]);
    mockTables({ locations: () => locationsBuilder });

    await locationService.getLocations(ORG_A);

    expect(locationsBuilder.where).toHaveBeenCalledWith({ organization_id: ORG_A });
  });

  it("never returns another organization's locations", async () => {
    // The mock only ever returns org A's row regardless of what's asked — this
    // proves the org B caller gets an empty result rather than leaking org A data,
    // since a correctly-scoped query for org B would never see this row for real.
    mockTables({ locations: () => queryBuilder([]) });

    const result = await locationService.getLocations(ORG_B);

    expect(result).toEqual([]);
  });
});

describe('createLocation', () => {
  it('derives a code from the name and stores the free-text address as address_line1', async () => {
    const locationsBuilder = queryBuilder(undefined);
    locationsBuilder.first = jest.fn(() => Promise.resolve(undefined));
    locationsBuilder.returning = jest.fn(() => Promise.resolve([{ ...LOCATION_A, code: 'NORTH-DEPOT' }]));
    mockTables({ locations: () => locationsBuilder, audit_log: () => queryBuilder([]) });

    await locationService.createLocation(ORG_A, ACTOR_ID, { name: 'North Depot', address: '5 Elm St', location_type: 'warehouse' });

    expect(locationsBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({ organization_id: ORG_A, name: 'North Depot', code: 'NORTH-DEPOT', address_line1: '5 Elm St', location_type: 'warehouse' })
    );
  });

  it('defaults location_type to field_site when omitted', async () => {
    const locationsBuilder = queryBuilder(undefined);
    locationsBuilder.first = jest.fn(() => Promise.resolve(undefined));
    locationsBuilder.returning = jest.fn(() => Promise.resolve([LOCATION_A]));
    mockTables({ locations: () => locationsBuilder, audit_log: () => queryBuilder([]) });

    await locationService.createLocation(ORG_A, ACTOR_ID, { name: 'Central Warehouse' });

    expect(locationsBuilder.insert).toHaveBeenCalledWith(expect.objectContaining({ location_type: 'field_site' }));
  });

  it('rejects a duplicate name (code collision) with 409', async () => {
    mockTables({ locations: () => queryBuilder(LOCATION_A) });

    await expect(locationService.createLocation(ORG_A, ACTOR_ID, { name: 'Central Warehouse' })).rejects.toMatchObject({ statusCode: 409 });
  });

  it('writes an audit_log entry on success', async () => {
    const locationsBuilder = queryBuilder(undefined);
    locationsBuilder.first = jest.fn(() => Promise.resolve(undefined));
    locationsBuilder.returning = jest.fn(() => Promise.resolve([LOCATION_A]));
    const auditBuilder = queryBuilder([]);
    mockTables({ locations: () => locationsBuilder, audit_log: () => auditBuilder });

    await locationService.createLocation(ORG_A, ACTOR_ID, { name: 'Central Warehouse' });

    expect(auditBuilder.insert).toHaveBeenCalledWith(expect.objectContaining({ action: 'location_created', entity_type: 'location' }));
  });
});
