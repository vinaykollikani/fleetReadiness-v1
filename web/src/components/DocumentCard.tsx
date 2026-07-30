import { useState } from 'react';
import toast from 'react-hot-toast';
import { documentApi } from '@/services/documentApi';
import { ApiError } from '@/services/api';
import { documentTypeIcon } from '@/lib/documents';
import { formatDate } from '@/lib/defects';
import type { DocumentListItem } from '@/types/document';

interface DocumentCardProps {
  accessToken: string;
  document: DocumentListItem;
  onViewDetails: (document: DocumentListItem) => void;
}

export default function DocumentCard({ accessToken, document, onViewDetails }: DocumentCardProps) {
  const [downloading, setDownloading] = useState(false);

  async function handleDownload() {
    setDownloading(true);
    try {
      await documentApi.download(accessToken, document.id, `${document.title}.pdf`);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : 'Failed to download document');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-5 shadow">
      <div className="mb-2 text-3xl">{documentTypeIcon(document.mime_type)}</div>
      <p className="mb-1 font-semibold text-gray-900">{document.title}</p>
      <p className="mb-2 text-sm text-gray-500">
        v{document.version}
        {document.asset_type ? ` · ${document.asset_type}` : ''}
        {document.manufacturer ? ` · ${document.manufacturer}` : ''}
      </p>
      <p className="mb-4 text-xs text-gray-400">Uploaded {formatDate(document.created_at)}</p>
      <div className="flex gap-3 text-sm font-medium">
        <button type="button" disabled={downloading} onClick={handleDownload} className="text-blue-600 hover:text-blue-700 disabled:opacity-50">
          {downloading ? 'Downloading…' : 'Download'}
        </button>
        <button type="button" onClick={() => onViewDetails(document)} className="text-gray-600 hover:text-gray-800">
          View Details
        </button>
      </div>
    </div>
  );
}
