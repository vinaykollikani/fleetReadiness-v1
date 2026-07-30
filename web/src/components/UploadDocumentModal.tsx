import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { documentApi } from '@/services/documentApi';
import { ApiError } from '@/services/api';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { DOCUMENT_TYPE_META, DOCUMENT_TYPE_OPTIONS } from '@/lib/documents';
import { ASSET_TYPE_META, ASSET_TYPE_OPTIONS } from '@/lib/assets';
import type { DocumentType } from '@/types/document';

const MAX_FILE_SIZE = 50 * 1024 * 1024;
const ALLOWED_TYPES = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'];

interface UploadDocumentModalProps {
  accessToken: string;
  onClose: () => void;
}

function ReplacesVersionPicker({ accessToken, value, onChange }: { accessToken: string; value: string; onChange: (id: string, title: string) => void }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const debouncedQuery = useDebouncedValue(query, 300);

  const docsQuery = useQuery({
    queryKey: ['documents', 'search', debouncedQuery],
    queryFn: () => documentApi.list(accessToken, { search: debouncedQuery || undefined, limit: 20 }),
    enabled: Boolean(accessToken) && open,
    staleTime: 30_000,
  });

  const options = docsQuery.data?.data ?? [];

  return (
    <div className="relative">
      <input
        type="text"
        value={open ? query : value}
        onFocus={() => {
          setOpen(true);
          setQuery('');
        }}
        onChange={(event) => setQuery(event.target.value)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Search existing document titles…"
        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      {open && (
        <ul className="absolute z-10 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-gray-200 bg-white shadow-lg">
          {options.length === 0 && <li className="px-3 py-2 text-sm text-gray-500">No matching documents</li>}
          {options.map((doc) => (
            <li key={doc.id}>
              <button
                type="button"
                onMouseDown={(event) => {
                  event.preventDefault();
                  onChange(doc.id, `${doc.title} (v${doc.version})`);
                  setOpen(false);
                }}
                className="w-full px-3 py-2 text-left text-sm hover:bg-gray-50"
              >
                {doc.title} <span className="text-gray-400">v{doc.version}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function UploadDocumentModal({ accessToken, onClose }: UploadDocumentModalProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [title, setTitle] = useState('');
  const [documentType, setDocumentType] = useState<DocumentType>('manual');
  const [version, setVersion] = useState('');
  const [assetType, setAssetType] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [model, setModel] = useState('');
  const [replacesVersion, setReplacesVersion] = useState(false);
  const [previousVersionId, setPreviousVersionId] = useState('');
  const [previousVersionLabel, setPreviousVersionLabel] = useState('');

  function pickFile(candidate: File | null) {
    if (!candidate) return;
    if (!ALLOWED_TYPES.includes(candidate.type)) {
      toast.error('Only PDF, Word, and plain text documents are allowed');
      return;
    }
    if (candidate.size > MAX_FILE_SIZE) {
      toast.error('File must be 50MB or smaller');
      return;
    }
    setFile(candidate);
  }

  const uploadMutation = useMutation({
    mutationFn: () =>
      documentApi.create(accessToken, {
        file: file as File,
        title,
        document_type: documentType,
        version,
        asset_type: assetType || undefined,
        manufacturer: manufacturer || undefined,
        model: model || undefined,
        previous_version_id: replacesVersion && previousVersionId ? previousVersionId : undefined,
      }),
    onSuccess: () => {
      toast.success('Document uploaded');
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      onClose();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Failed to upload document'),
  });

  const valid = Boolean(file) && title.trim() && version.trim();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 px-4">
      <div className="w-full max-w-lg rounded-lg bg-white shadow-lg">
        <div className="border-b border-gray-200 px-6 py-4">
          <h2 className="text-lg font-bold text-gray-900">Upload Document</h2>
        </div>
        <div className="max-h-[70vh] space-y-4 overflow-y-auto px-6 py-4">
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragOver(false);
              pickFile(event.dataTransfer.files[0] ?? null);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`cursor-pointer rounded-lg border-2 border-dashed p-6 text-center text-sm transition ${
              dragOver ? 'border-blue-400 bg-blue-50' : 'border-gray-300 text-gray-500'
            }`}
          >
            {file ? <p className="font-medium text-gray-900">{file.name}</p> : <p>Drag and drop a file here, or click to browse (PDF, Word, or text — 50MB max)</p>}
            <input
              ref={fileInputRef}
              type="file"
              accept={ALLOWED_TYPES.join(',')}
              className="hidden"
              onChange={(event) => pickFile(event.target.files?.[0] ?? null)}
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Title</label>
            <input
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Document Type</label>
              <select
                value={documentType}
                onChange={(event) => setDocumentType(event.target.value as DocumentType)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {DOCUMENT_TYPE_OPTIONS.map((type) => (
                  <option key={type} value={type}>
                    {DOCUMENT_TYPE_META[type]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Version</label>
              <input
                type="text"
                placeholder="e.g. 1.0"
                value={version}
                onChange={(event) => setVersion(event.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Asset Type</label>
              <select
                value={assetType}
                onChange={(event) => setAssetType(event.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">-- Optional --</option>
                {ASSET_TYPE_OPTIONS.map((type) => (
                  <option key={type} value={type}>
                    {ASSET_TYPE_META[type]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Manufacturer</label>
              <input
                type="text"
                value={manufacturer}
                onChange={(event) => setManufacturer(event.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Model</label>
            <input
              type="text"
              value={model}
              onChange={(event) => setModel(event.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={replacesVersion}
              onChange={(event) => {
                setReplacesVersion(event.target.checked);
                if (!event.target.checked) {
                  setPreviousVersionId('');
                  setPreviousVersionLabel('');
                }
              }}
              className="rounded text-blue-600"
            />
            Replaces an existing version
          </label>

          {replacesVersion && (
            <ReplacesVersionPicker
              accessToken={accessToken}
              value={previousVersionLabel}
              onChange={(id, label) => {
                setPreviousVersionId(id);
                setPreviousVersionLabel(label);
              }}
            />
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-gray-200 px-6 py-4">
          <button type="button" onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 font-medium text-gray-700 hover:bg-gray-50">
            Cancel
          </button>
          <button
            type="button"
            disabled={!valid || uploadMutation.isPending}
            onClick={() => uploadMutation.mutate()}
            className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white transition hover:bg-blue-700 disabled:bg-blue-300"
          >
            {uploadMutation.isPending ? 'Uploading…' : 'Upload'}
          </button>
        </div>
      </div>
    </div>
  );
}
