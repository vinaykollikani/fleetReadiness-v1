import { Fragment, useState } from 'react';
import JsonDiff from '@/components/JsonDiff';
import { formatDate } from '@/lib/defects';
import type { AuditLogEntry } from '@/types/auditLog';

interface AuditLogTableProps {
  entries: AuditLogEntry[];
}

function actionLabel(action: string): string {
  return action.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function AuditLogTable({ entries }: AuditLogTableProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (entries.length === 0) {
    return <p className="px-4 py-10 text-center text-sm text-gray-500">No audit log entries found</p>;
  }

  return (
    <table className="min-w-full divide-y divide-gray-200">
      <thead className="bg-gray-50">
        <tr>
          <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Timestamp</th>
          <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">User</th>
          <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Action</th>
          <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Entity Type</th>
          <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Entity ID</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {entries.map((entry) => {
          const expanded = expandedId === entry.id;
          return (
            <Fragment key={entry.id}>
              <tr className="cursor-pointer hover:bg-gray-50" onClick={() => setExpandedId(expanded ? null : entry.id)}>
                <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-700">{formatDate(entry.created_at)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-700">{entry.created_by_name ?? 'System'}</td>
                <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-900">{actionLabel(entry.action)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-700">{entry.entity_type}</td>
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-gray-500">{entry.entity_id.slice(0, 8)}</td>
              </tr>
              {expanded && (
                <tr>
                  <td colSpan={5} className="bg-gray-50 px-4 py-4">
                    <JsonDiff before={entry.before_state} after={entry.after_state} />
                  </td>
                </tr>
              )}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}
