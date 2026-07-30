import { useForm } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';
import { assetApi } from '@/services/assetApi';
import { ASSET_STATUS_META, ASSET_STATUS_OPTIONS, ASSET_TYPE_META, ASSET_TYPE_OPTIONS } from '@/lib/assets';
import type { AssetDetail, AssetStatus, AssetType } from '@/types/asset';

const CODE_PATTERN = /^[A-Za-z0-9-]+$/;

export interface AssetFormValues {
  code: string;
  name: string;
  asset_type: AssetType | '';
  status: AssetStatus | '';
  serial_number: string;
  manufacturer: string;
  model: string;
  location_id: string;
  notes: string;
}

interface AssetFormProps {
  accessToken: string;
  initialValues?: Partial<AssetFormValues>;
  submitting: boolean;
  submitLabel: string;
  onSubmit: (values: AssetFormValues) => Promise<void> | void;
  onCancel: () => void;
}

const DEFAULT_VALUES: AssetFormValues = {
  code: '',
  name: '',
  asset_type: '',
  status: 'new',
  serial_number: '',
  manufacturer: '',
  model: '',
  location_id: '',
  notes: '',
};

export function assetToFormValues(asset: AssetDetail): AssetFormValues {
  return {
    code: asset.code,
    name: asset.name,
    asset_type: (asset.asset_type as AssetType) ?? '',
    status: asset.status,
    serial_number: asset.serial_number ?? '',
    manufacturer: asset.manufacturer ?? '',
    model: asset.model ?? '',
    location_id: asset.location_id ?? '',
    notes: typeof asset.metadata?.notes === 'string' ? (asset.metadata.notes as string) : '',
  };
}

export default function AssetForm({ accessToken, initialValues, submitting, submitLabel, onSubmit, onCancel }: AssetFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AssetFormValues>({ defaultValues: { ...DEFAULT_VALUES, ...initialValues } });

  const locationsQuery = useQuery({
    queryKey: ['locations'],
    queryFn: () => assetApi.getLocations(accessToken),
    enabled: Boolean(accessToken),
    staleTime: 5 * 60_000,
  });

  const submit = handleSubmit((values) => onSubmit({ ...values, code: values.code.trim().toUpperCase() }));

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div className="space-y-6">
          <div>
            <label htmlFor="code" className="mb-1 block text-sm font-medium text-gray-700">
              Asset Code
            </label>
            {errors.code && <p className="mb-1 text-sm text-red-600">{errors.code.message}</p>}
            <input
              id="code"
              type="text"
              placeholder="e.g. DRONE-001"
              {...register('code', {
                required: 'Asset code is required',
                pattern: { value: CODE_PATTERN, message: 'Only letters, numbers, and hyphens are allowed' },
              })}
              className={`w-full rounded-lg border px-3 py-2 font-mono uppercase focus:outline-none focus:ring-2 focus:ring-blue-500 ${errors.code ? 'border-red-300' : 'border-gray-300'}`}
            />
          </div>

          <div>
            <label htmlFor="serial_number" className="mb-1 block text-sm font-medium text-gray-700">
              Serial Number
            </label>
            <input
              id="serial_number"
              type="text"
              {...register('serial_number')}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label htmlFor="manufacturer" className="mb-1 block text-sm font-medium text-gray-700">
              Manufacturer
            </label>
            <input
              id="manufacturer"
              type="text"
              {...register('manufacturer')}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label htmlFor="model" className="mb-1 block text-sm font-medium text-gray-700">
              Model
            </label>
            <input
              id="model"
              type="text"
              {...register('model')}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="space-y-6">
          <div>
            <label htmlFor="asset_type" className="mb-1 block text-sm font-medium text-gray-700">
              Asset Type
            </label>
            {errors.asset_type && <p className="mb-1 text-sm text-red-600">{errors.asset_type.message}</p>}
            <select
              id="asset_type"
              {...register('asset_type', { required: 'Select an asset type' })}
              className={`w-full rounded-lg border px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 ${errors.asset_type ? 'border-red-300' : 'border-gray-300'}`}
            >
              <option value="">-- Select --</option>
              {ASSET_TYPE_OPTIONS.map((type) => (
                <option key={type} value={type}>
                  {ASSET_TYPE_META[type]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="status" className="mb-1 block text-sm font-medium text-gray-700">
              Status
            </label>
            {errors.status && <p className="mb-1 text-sm text-red-600">{errors.status.message}</p>}
            <select
              id="status"
              {...register('status', { required: 'Select a status' })}
              className={`w-full rounded-lg border px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 ${errors.status ? 'border-red-300' : 'border-gray-300'}`}
            >
              {ASSET_STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {ASSET_STATUS_META[status].label} ({status})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="location_id" className="mb-1 block text-sm font-medium text-gray-700">
              Location
            </label>
            <select
              id="location_id"
              disabled={locationsQuery.isLoading}
              {...register('location_id')}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
            >
              <option value="">{locationsQuery.isLoading ? 'Loading locations…' : '-- No location --'}</option>
              {locationsQuery.data?.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="name" className="mb-1 block text-sm font-medium text-gray-700">
              Name
            </label>
            {errors.name && <p className="mb-1 text-sm text-red-600">{errors.name.message}</p>}
            <input
              id="name"
              type="text"
              {...register('name', { required: 'Name is required' })}
              className={`w-full rounded-lg border px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 ${errors.name ? 'border-red-300' : 'border-gray-300'}`}
            />
          </div>
        </div>
      </div>

      <div>
        <label htmlFor="notes" className="mb-1 block text-sm font-medium text-gray-700">
          Description / Notes
        </label>
        <textarea
          id="notes"
          rows={4}
          {...register('notes')}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      <div className="flex items-center justify-end gap-3 border-t border-gray-100 pt-2">
        <button type="button" onClick={onCancel} className="rounded-lg border border-gray-300 px-4 py-2 font-medium text-gray-700 hover:bg-gray-50">
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 font-medium text-white transition hover:bg-blue-700 disabled:bg-blue-300"
        >
          {submitting ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
