import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { PhotoIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { assetApi } from '@/services/assetApi';
import { useDefectFormStore, MAX_DEFECT_PHOTOS } from '@/store/defectFormStore';
import { SEVERITY_META, SEVERITY_OPTIONS } from '@/lib/defects';
import type { Asset } from '@/types/asset';
import type { DefectSeverity } from '@/types/defect';

const DESCRIPTION_MAX = 500;
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

export interface DefectFormValues {
  asset_id: string;
  description: string;
  severity: DefectSeverity;
}

interface DefectFormProps {
  accessToken: string;
  onSubmit: (values: DefectFormValues, photos: File[]) => Promise<void> | void;
  submitting: boolean;
  onCancel: () => void;
}

function readinessDotClass(status: Asset['readiness']['code']): string {
  if (status === 'ready') return 'bg-status-ready';
  if (status === 'caution') return 'bg-status-caution';
  return 'bg-status-down';
}

function AssetCombobox({
  assets,
  value,
  onChange,
  error,
}: {
  assets: Asset[];
  value: string;
  onChange: (assetId: string) => void;
  error?: string;
}) {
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
      <label htmlFor="asset-combobox" className="block text-sm font-medium text-gray-700 mb-1">
        Asset
      </label>
      <input
        id="asset-combobox"
        role="combobox"
        aria-expanded={open}
        aria-controls="asset-combobox-listbox"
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
        <ul id="asset-combobox-listbox" className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-lg border border-gray-200 bg-white shadow-lg">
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

export default function DefectForm({ accessToken, onSubmit, submitting, onCancel }: DefectFormProps) {
  const {
    register,
    handleSubmit,
    watch,
    control,
    formState: { errors },
  } = useForm<DefectFormValues>({ defaultValues: { asset_id: '', description: '', severity: undefined } });

  const [photoError, setPhotoError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const photos = useDefectFormStore((state) => state.photos);
  const addPhotos = useDefectFormStore((state) => state.addPhotos);
  const removePhoto = useDefectFormStore((state) => state.removePhoto);

  const assetsQuery = useQuery({
    queryKey: ['assets', 'options'],
    queryFn: () => assetApi.list(accessToken, { limit: 100 }),
    enabled: Boolean(accessToken),
    staleTime: 60_000,
  });

  const description = watch('description') ?? '';

  function handleFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    const invalid = files.find((file) => !file.type.startsWith('image/'));
    if (invalid) {
      setPhotoError('Only image files (jpg, png, webp) are allowed');
      return;
    }
    const tooLarge = files.find((file) => file.size > MAX_PHOTO_BYTES);
    if (tooLarge) {
      setPhotoError(`"${tooLarge.name}" is larger than 10MB`);
      return;
    }
    if (photos.length + files.length > MAX_DEFECT_PHOTOS) {
      setPhotoError(`You can attach up to ${MAX_DEFECT_PHOTOS} photos`);
      return;
    }
    setPhotoError(null);
    addPhotos(files);
  }

  const submit = handleSubmit((values) => onSubmit(values, photos.map((photo) => photo.file)));

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <div>
        <Controller
          name="asset_id"
          control={control}
          rules={{ required: 'Select the asset this defect applies to' }}
          render={({ field }) => (
            <AssetCombobox
              assets={assetsQuery.data?.data ?? []}
              value={field.value}
              onChange={field.onChange}
              error={errors.asset_id?.message}
            />
          )}
        />
      </div>

      <div>
        <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-1">
          Description
        </label>
        {errors.description && <p className="mb-1 text-sm text-red-600">{errors.description.message}</p>}
        <textarea
          id="description"
          rows={4}
          placeholder="What's wrong with this asset?"
          maxLength={DESCRIPTION_MAX}
          {...register('description', { required: 'Describe the issue', maxLength: DESCRIPTION_MAX })}
          className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${errors.description ? 'border-red-300' : 'border-gray-300'}`}
        />
        <div className="mt-1 flex items-center justify-between">
          <p className="text-xs text-gray-500">Be specific: describe symptoms, when it happens, what you already tried</p>
          <p className="text-xs text-gray-400 whitespace-nowrap ml-2">
            {description.length}/{DESCRIPTION_MAX}
          </p>
        </div>
      </div>

      <div>
        <p className="block text-sm font-medium text-gray-700 mb-2">Severity</p>
        {errors.severity && <p className="mb-1 text-sm text-red-600">{errors.severity.message}</p>}
        <div className="space-y-2">
          {SEVERITY_OPTIONS.map((severity) => (
            <label
              key={severity}
              className="flex items-start gap-3 rounded-lg border border-gray-200 px-3 py-2 cursor-pointer hover:bg-gray-50 has-[:checked]:border-blue-400 has-[:checked]:bg-blue-50"
            >
              <input
                type="radio"
                value={severity}
                {...register('severity', { required: 'Select a severity' })}
                className="mt-1 text-blue-600"
              />
              <span>
                <span className={`font-medium ${SEVERITY_META[severity].badge} px-1.5 py-0.5 rounded`}>{SEVERITY_META[severity].label}</span>
                <span className="ml-2 text-sm text-gray-600">{SEVERITY_META[severity].description}</span>
              </span>
            </label>
          ))}
        </div>
      </div>

      <div>
        <p className="block text-sm font-medium text-gray-700 mb-2">Photos</p>
        {photoError && <p className="mb-1 text-sm text-red-600">{photoError}</p>}
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragActive(false);
            if (event.dataTransfer.files.length) handleFiles(event.dataTransfer.files);
          }}
          onClick={() => document.getElementById('photo-input')?.click()}
          className={`flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-8 cursor-pointer text-center ${
            dragActive ? 'border-blue-400 bg-blue-50' : 'border-gray-300'
          }`}
        >
          <PhotoIcon className="h-8 w-8 text-gray-400" />
          <p className="text-sm text-gray-600">Drag photos here or click to upload</p>
          <p className="text-xs text-gray-400">Up to {MAX_DEFECT_PHOTOS} images, 10MB each</p>
          <input
            id="photo-input"
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(event) => {
              if (event.target.files?.length) handleFiles(event.target.files);
              event.target.value = '';
            }}
          />
        </div>

        {photos.length > 0 && (
          <div className="mt-3 grid grid-cols-3 sm:grid-cols-5 gap-3">
            {photos.map((photo, index) => (
              <div key={photo.previewUrl} className="relative aspect-square rounded-lg overflow-hidden border border-gray-200">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.previewUrl} alt={photo.file.name} className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => removePhoto(index)}
                  aria-label={`Remove ${photo.file.name}`}
                  className="absolute top-1 right-1 rounded-full bg-black/60 text-white p-0.5 hover:bg-black/80"
                >
                  <XMarkIcon className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-end gap-3 pt-2 border-t border-gray-100">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white px-4 py-2 rounded-lg font-medium transition"
        >
          {submitting ? 'Reporting…' : 'Report Defect'}
        </button>
      </div>
    </form>
  );
}
