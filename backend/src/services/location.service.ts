import db from '../config/database';
import { AppError } from '../middleware/errorHandler';
import logger from '../utils/logger';
import { CreateLocationInput, LocationListItem, LocationRecord } from '../types/location';
import { getClientIp } from '../utils/requestContext';

const log = logger.child({ module: 'location.service' });

function formatAddress(row: Pick<LocationRecord, 'address_line1' | 'city' | 'state' | 'postal_code' | 'country'>): string {
  return [row.address_line1, row.city, row.state, row.postal_code, row.country].filter(Boolean).join(', ');
}

/** Derives a unique-per-org `code` from the name (the table's code column is
 * NOT NULL/unique, but the API's create body doesn't take one explicitly). */
function deriveCode(name: string): string {
  const base = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
  return base || 'LOCATION';
}

export async function getLocations(organizationId: string): Promise<LocationListItem[]> {
  const rows = await db('locations')
    .where({ organization_id: organizationId })
    .orderBy('name', 'asc')
    .select('id', 'name', 'location_type', 'address_line1', 'city', 'state', 'postal_code', 'country');

  return rows.map((row: LocationRecord) => ({
    id: row.id,
    name: row.name,
    address: formatAddress(row),
    location_type: row.location_type,
  }));
}

export async function createLocation(organizationId: string, actorUserId: string, input: CreateLocationInput): Promise<LocationRecord> {
  const code = deriveCode(input.name);
  const existing = await db('locations').where({ organization_id: organizationId, code }).first();
  if (existing) {
    throw new AppError('A location with this name already exists in the organization', 409);
  }

  const [location] = await db('locations')
    .insert({
      organization_id: organizationId,
      name: input.name,
      code,
      location_type: input.location_type ?? 'field_site',
      address_line1: input.address ?? null,
    })
    .returning('*');

  await db('audit_log').insert({
    organization_id: organizationId,
    user_id: actorUserId,
    entity_type: 'location',
    ip_address: getClientIp() ?? null,
    entity_id: location.id,
    action: 'location_created',
    before_state: null,
    after_state: location,
  });

  log.info({ locationId: location.id, organizationId }, 'Location created');

  return location;
}
