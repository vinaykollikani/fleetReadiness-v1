import { useState } from 'react';
import Head from 'next/head';
import { useQuery } from '@tanstack/react-query';
import { MagnifyingGlassIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { documentApi } from '@/services/documentApi';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import DocumentCard from '@/components/DocumentCard';
import UploadDocumentModal from '@/components/UploadDocumentModal';
import { DOCUMENT_TYPE_META, DOCUMENT_TYPE_OPTIONS, formatFileSize } from '@/lib/documents';
import { ASSET_TYPE_META, ASSET_TYPE_OPTIONS } from '@/lib/assets';
import { formatDate } from '@/lib/defects';
import type { DocumentListItem, DocumentType } from '@/types/document';

const UPLOAD_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor', 'compliance_officer'];

function DocumentDetailsPanel({ document, onClose }: { document: DocumentListItem; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 px-4">
      <div className="w-full max-w-lg rounded-lg bg-white shadow-lg">
        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
          <h2 className="text-lg font-bold text-gray-900">{document.title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-600">
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>
        <div className="px-6 py-4">
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-gray-500">Type</dt>
              <dd className="text-gray-900">{document.document_type ? DOCUMENT_TYPE_META[document.document_type] : '—'}</dd>
            </div>
            <div>
              <dt className="text-gray-500">Version</dt>
              <dd className="text-gray-900">{document.version}</dd>
            </div>
            <div>
              <dt className="text-gray-500">Asset Type</dt>
              <dd className="text-gray-900">{document.asset_type || '—'}</dd>
            </div>
            <div>
              <dt className="text-gray-500">Manufacturer</dt>
              <dd className="text-gray-900">{document.manufacturer || '—'}</dd>
            </div>
            <div>
              <dt className="text-gray-500">Model</dt>
              <dd className="text-gray-900">{document.model || '—'}</dd>
            </div>
            <div>
              <dt className="text-gray-500">File Size</dt>
              <dd className="text-gray-900">{formatFileSize(document.file_size_bytes)}</dd>
            </div>
            <div>
              <dt className="text-gray-500">Uploaded By</dt>
              <dd className="text-gray-900">{document.uploader ? `${document.uploader.first_name} ${document.uploader.last_name}` : '—'}</dd>
            </div>
            <div>
              <dt className="text-gray-500">Uploaded</dt>
              <dd className="text-gray-900">{formatDate(document.created_at)}</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}

export default function DocumentsPage() {
  const { isAuthenticated, accessToken, user } = useRequireAuth();
  const [search, setSearch] = useState('');
  const [documentType, setDocumentType] = useState<DocumentType | ''>('');
  const [assetType, setAssetType] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [detailsDoc, setDetailsDoc] = useState<DocumentListItem | null>(null);
  const debouncedSearch = useDebouncedValue(search, 300);

  const documentsQuery = useQuery({
    queryKey: ['documents', { search: debouncedSearch, documentType, assetType, manufacturer }],
    queryFn: () =>
      documentApi.list(accessToken as string, {
        search: debouncedSearch || undefined,
        document_type: documentType || undefined,
        asset_type: assetType || undefined,
        manufacturer: manufacturer || undefined,
        limit: 50,
      }),
    enabled: Boolean(accessToken),
  });

  if (!isAuthenticated || !accessToken) {
    return null;
  }

  const canUpload = user?.roles.some((role) => UPLOAD_ROLES.includes(role)) ?? false;

  return (
    <>
      <Head>
        <title>Documents & Manuals · Fleet Readiness</title>
      </Head>
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-gray-900">Documents & Manuals</h1>
          {canUpload && (
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
            >
              Upload Document
            </button>
          )}
        </div>

        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative max-w-md flex-1">
            <MagnifyingGlassIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search documents"
              className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <select
            value={documentType}
            onChange={(event) => setDocumentType(event.target.value as DocumentType | '')}
            className="rounded-lg border border-gray-300 px-2 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All types</option>
            {DOCUMENT_TYPE_OPTIONS.map((type) => (
              <option key={type} value={type}>
                {DOCUMENT_TYPE_META[type]}
              </option>
            ))}
          </select>
          <select
            value={assetType}
            onChange={(event) => setAssetType(event.target.value)}
            className="rounded-lg border border-gray-300 px-2 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All asset types</option>
            {ASSET_TYPE_OPTIONS.map((type) => (
              <option key={type} value={type}>
                {ASSET_TYPE_META[type]}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={manufacturer}
            onChange={(event) => setManufacturer(event.target.value)}
            placeholder="Manufacturer"
            className="max-w-[10rem] rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {documentsQuery.isLoading && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="h-40 animate-pulse rounded-lg bg-gray-100" />
            ))}
          </div>
        )}

        {documentsQuery.isError && !documentsQuery.isLoading && (
          <div className="rounded-lg border border-gray-200 bg-white p-6 text-center shadow">
            <p className="mb-3 text-sm text-gray-600">Failed to load documents, retry</p>
            <button
              type="button"
              onClick={() => documentsQuery.refetch()}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Retry
            </button>
          </div>
        )}

        {!documentsQuery.isLoading && !documentsQuery.isError && (documentsQuery.data?.data.length ?? 0) === 0 && (
          <div className="rounded-lg border border-gray-200 bg-white p-10 text-center text-sm text-gray-500 shadow">No documents found</div>
        )}

        {!documentsQuery.isLoading && (documentsQuery.data?.data.length ?? 0) > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {documentsQuery.data?.data.map((doc) => (
              <DocumentCard key={doc.id} accessToken={accessToken} document={doc} onViewDetails={setDetailsDoc} />
            ))}
          </div>
        )}
      </div>

      {uploadOpen && <UploadDocumentModal accessToken={accessToken} onClose={() => setUploadOpen(false)} />}
      {detailsDoc && <DocumentDetailsPanel document={detailsDoc} onClose={() => setDetailsDoc(null)} />}
    </>
  );
}
