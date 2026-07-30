export type LocationType = 'warehouse' | 'field_site' | 'headquarters';

export interface LocationRecord {
  id: string;
  organization_id: string;
  name: string;
  code: string;
  location_type: LocationType;
  address_line1: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  country: string | null;
  latitude: string | number | null;
  longitude: string | number | null;
  created_at: Date;
  updated_at: Date;
}

/** The table has no single "address" column (it's split into address_line1/city/
 * state/postal_code/country) — the API's flat `address` field is a formatted
 * composite of those, and on create the caller's free-text `address` is stored
 * as address_line1 since that's the closest single free-text column. */
export interface CreateLocationInput {
  name: string;
  address?: string;
  location_type?: LocationType;
}

export interface LocationListItem {
  id: string;
  name: string;
  address: string;
  location_type: LocationType;
}
