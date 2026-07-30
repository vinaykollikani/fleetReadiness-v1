import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { assetApi } from '@/services/assetApi';
import { defectApi } from '@/services/defectApi';
import { CASE_PRIORITY_META, CASE_PRIORITY_OPTIONS, calculateSlaDueAt, formatSlaDeadline } from '@/lib/cases';
import type { Asset } from '@/types/asset';
import type { CasePriority } from '@/types/case';

const DESCRIPTION_MAX = 1000;

export interface CaseFormValues {
  asset_id: string;
  title: string;
  description: string;
  priority: CasePriority;
  defect_id: string;
}

interface CaseFormProps {
  accessToken: string;
  submitting: boolean;
  onSubmit: (values: CaseFormValues) => Promise<void> | void;
  onCancel: () => void;
}

function readinessDotClass(status: Asset['readiness']['code']): string {
  if (status === 'ready') return 'bg-status-ready';
  if (status === 'caution') return 'bg-status-caution';
  return 'bg-status-down';
}

function AssetCombobox({ assets, value, onChange, error }: { assets: Asset[]; value: string; onChange: (assetId: string) => void; error?: string }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);

  const selected = assets.find((asset) => asset.id === value) ?? null;
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return assets;
    return assets.filter((asset) => `${asset.code} ${asset.name}`.toLowerCase().includes(term));
  }, [assets, query]);

  return (
    <div className="relative">
      <label htmlFor="case-asset-combobox" className="block text-sm font-medium text-gray-700 mb-1">
        Asset
      </label>
      <input
        id="case-asset-combobox"
        role="combobox"
        aria-expanded={open}
        aria-controls="case-asset-combobox-listbox"
        autoComplete="off"
        value={open ? query : selected ? `${selected.code} - ${selected.name}` : ''}
        onFocus={() => {
          setOpen(true);
          setQuery('');
        }}
        onChange={(event) => setQuery(event.target.value)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Search by code or name…"
        className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${error ? 'border-red-300' : 'border-gray-300'}`}
      />
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}

      {open && (
        <ul id="case-asset-combobox-listbox" className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-lg border border-gray-200 bg-white shadow-lg">
          {filtered.length === 0 && <li className="px-3 py-2 text-sm text-gray-500">No matching assets</li>}
          {filtered.map((asset) => (
            <li key={asset.id}>
              <button
                type="button"
                onMouseDown={(event) => {
                  event.preventDefault();
                  onChange(asset.id);
                  setOpen(false);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm hover:bg-gray-50"
              >
                <span className={`h-2 w-2 rounded-full ${readinessDotClass(asset.readiness.code)}`} />
                <span className="font-medium text-gray-900">{asset.code}</span>
                <span className="text-gray-500">- {asset.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function CaseForm({ accessToken, submitting, onSubmit, onCancel }: CaseFormProps) {
  const [source, setSource] = useState<'defect' | 'manual'>('manual');

  const {
    register,
    handleSubmit,
    watch,
    control,
    setValue,
    formState: { errors },
  } = useForm<CaseFormValues>({ defaultValues: { asset_id: '', title: '', description: '', priority: undefined, defect_id: '' } });

  const assetsQuery = useQuery({
    queryKey: ['assets', 'options'],
    queryFn: () => assetApi.list(accessToken, { limit: 100 }),
    enabled: Boolean(accessToken),
    staleTime: 60_000,
  });

  const openDefectsQuery = useQuery({
    queryKey: ['defects', 'open-options'],
    queryFn: () => defectApi.list(accessToken, { status: 'open', limit: 100 }),
    enabled: Boolean(accessToken) && source === 'defect',
    staleTime: 30_000,
  });

  const description = watch('description') ?? '';
  const priority = watch('priority');
  const slaDueAt = priority ? calculateSlaDueAt(priority) : null;

  function applyDefect(defectId: string) {
    setValue('defect_id', defectId);
    const defect = openDefectsQuery.data?.data.find((item) => item.id === defectId);
    if (defect) {
      setValue('title', defect.title);
      setValue('description', defect.description ?? '');
      if (defect.asset_id) setValue('asset_id', defect.asset_id);
    }
  }

  const submit = handleSubmit((values) => onSubmit(values));

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <Controller
        name="asset_id"
        control={control}
        rules={{ required: 'Select the asset this case applies to' }}
        render={({ field }) => (
          <AssetCombobox assets={assetsQuery.data?.data ?? []} value={field.value} onChange={field.onChange} error={errors.asset_id?.message} />
        )}
      />

      <div>
        <p className="block text-sm font-medium text-gray-700 mb-2">Source</p>
        <div className="flex gap-4">
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="radio" checked={source === 'manual'} onChange={() => setSource('manual')} className="text-blue-600" />
            Manual
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="radio" checked={source === 'defect'} onChange={() => setSource('defect')} className="text-blue-600" />
            From Defect
          </label>
        </div>

        {source === 'defect' && (
          <select
            className="mt-3 w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={watch('defect_id')}
            onChange={(event) => applyDefect(event.target.value)}
          >
            <option value="">Select an open defect…</option>
            {openDefectsQuery.data?.data.map((defect) => (
              <option key={defect.id} value={defect.id}>
                {defect.title} ({defect.severity})
              </option>
            ))}
          </select>
        )}
      </div>

      <div>
        <label htmlFor="title" className="block text-sm font-medium text-gray-700 mb-1">
          Title
        </label>
        {errors.title && <p className="mb-1 text-sm text-red-600">{errors.title.message}</p>}
        <input
          id="title"
          type="text"
          placeholder="e.g. Battery replacement required"
          {...register('title', { required: 'Title is required', maxLength: 255 })}
          className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${errors.title ? 'border-red-300' : 'border-gray-300'}`}
        />
      </div>

      <div>
        <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-1">
          Description
        </label>
        <textarea
          id="description"
          rows={4}
          maxLength={DESCRIPTION_MAX}
          {...register('description', { maxLength: DESCRIPTION_MAX })}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <p className="mt-1 text-xs text-gray-400 text-right">
          {description.length}/{DESCRIPTION_MAX}
        </p>
      </div>

      <div>
        <p className="block text-sm font-medium text-gray-700 mb-2">Priority</p>
        {errors.priority && <p className="mb-1 text-sm text-red-600">{errors.priority.message}</p>}
        <div className="space-y-2">
          {CASE_PRIORITY_OPTIONS.map((option) => (
            <label
              key={option}
              className="flex items-start gap-3 rounded-lg border border-gray-200 px-3 py-2 cursor-pointer hover:bg-gray-50 has-[:checked]:border-blue-400 has-[:checked]:bg-blue-50"
            >
              <input type="radio" value={option} {...register('priority', { required: 'Select a priority' })} className="mt-1 text-blue-600" />
              <span>
                <span className={`font-medium ${CASE_PRIORITY_META[option].badge} px-1.5 py-0.5 rounded`}>{CASE_PRIORITY_META[option].label}</span>
                <span className="ml-2 text-sm text-gray-600">{CASE_PRIORITY_META[option].description}</span>
              </span>
            </label>
          ))}
        </div>

        {slaDueAt && (
          <p className="mt-2 text-sm text-gray-600">
            Case will be due: <span className="font-medium text-gray-900">{formatSlaDeadline(slaDueAt.toISOString())}</span> (
            {Math.round((slaDueAt.getTime() - Date.now()) / (60 * 60 * 1000))} hours from now)
          </p>
        )}
      </div>

      <div className="flex items-center justify-end gap-3 pt-2 border-t border-gray-100">
        <button type="button" onClick={onCancel} className="px-4 py-2 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50">
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white px-4 py-2 rounded-lg font-medium transition"
        >
          {submitting ? 'Creating…' : 'Create Case'}
        </button>
      </div>
    </form>
  );
}
