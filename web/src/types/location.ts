export type LocationType = 'warehouse' | 'field_site' | 'headquarters';

export interface LocationListItem {
  id: string;
  name: string;
  address: string;
  location_type: LocationType;
}
