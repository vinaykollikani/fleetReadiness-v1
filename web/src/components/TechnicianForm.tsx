import { useForm } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';
import { assetApi } from '@/services/assetApi';
import { TECHNICIAN_STATUS_META, TECHNICIAN_STATUS_OPTIONS } from '@/lib/technicians';
import type { TechnicianStatus } from '@/types/technician';

export interface TechnicianFormValues {
  user_id: string;
  employee_code: string;
  location_id: string;
  status: TechnicianStatus;
}

interface TechnicianFormProps {
  accessToken: string;
  mode: 'create' | 'edit';
  initialValues?: Partial<TechnicianFormValues>;
  submitting: boolean;
  submitLabel: string;
  onSubmit: (values: TechnicianFormValues) => Promise<void> | void;
  onCancel: () => void;
}

const DEFAULT_VALUES: TechnicianFormValues = { user_id: '', employee_code: '', location_id: '', status: 'available' };

export default function TechnicianForm({ accessToken, mode, initialValues, submitting, submitLabel, onSubmit, onCancel }: TechnicianFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<TechnicianFormValues>({ defaultValues: { ...DEFAULT_VALUES, ...initialValues } });

  const locationsQuery = useQuery({
    queryKey: ['locations'],
    queryFn: () => assetApi.getLocations(accessToken),
    enabled: Boolean(accessToken),
    staleTime: 5 * 60_000,
  });

  const submit = handleSubmit((values) => onSubmit(values));

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      {mode === 'create' && (
        <div>
          <label htmlFor="user_id" className="mb-1 block text-sm font-medium text-gray-700">
            User ID
          </label>
          {errors.user_id && <p className="mb-1 text-sm text-red-600">{errors.user_id.message}</p>}
          <input
            id="user_id"
            type="text"
            placeholder="Existing user's UUID"
            {...register('user_id', { required: 'A user ID is required' })}
            className={`w-full rounded-lg border px-3 py-2 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${errors.user_id ? 'border-red-300' : 'border-gray-300'}`}
          />
          <p className="mt-1 text-xs text-gray-500">
            No user directory endpoint exists yet — paste the UUID of an existing user account to attach a technician profile to it.
          </p>
        </div>
      )}

      <div>
        <label htmlFor="employee_code" className="mb-1 block text-sm font-medium text-gray-700">
          Employee Number
        </label>
        <input
          id="employee_code"
          type="text"
          {...register('employee_code')}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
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

      {mode === 'edit' && (
        <div>
          <label htmlFor="status" className="mb-1 block text-sm font-medium text-gray-700">
            Status
          </label>
          <select
            id="status"
            {...register('status')}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {TECHNICIAN_STATUS_OPTIONS.map((status) => (
              <option key={status} value={status}>
                {TECHNICIAN_STATUS_META[status].label}
              </option>
            ))}
          </select>
        </div>
      )}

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
