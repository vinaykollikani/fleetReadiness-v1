import { formatDate } from '@/lib/defects';

export interface AuditTrailEvent {
  id: string;
  action: string;
  created_at: string;
  created_by_name?: string | null;
}

interface AuditTrailProps {
  events: AuditTrailEvent[];
  viewAllHref?: string;
  limit?: number;
}

function actionLabel(action: string): string {
  return action
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function AuditTrail({ events, viewAllHref, limit = 10 }: AuditTrailProps) {
  const sorted = [...events].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  const shown = sorted.slice(0, limit);

  if (shown.length === 0) {
    return <p className="text-sm text-gray-500">No history yet.</p>;
  }

  return (
    <div>
      <ul className="space-y-3">
        {shown.map((event) => (
          <li key={event.id} className="flex gap-3 text-sm">
            <span className="mt-1.5 h-2 w-2 flex-shrink-0 rounded-full bg-blue-500" />
            <div>
              <p className="text-gray-900">
                <span className="text-gray-500">{formatDate(event.created_at)}</span>
                {event.created_by_name && <span className="font-medium ml-2">{event.created_by_name}</span>}
              </p>
              <p className="text-gray-700">{actionLabel(event.action)}</p>
            </div>
          </li>
        ))}
      </ul>
      {viewAllHref && sorted.length > limit && (
        <a href={viewAllHref} className="mt-3 inline-block text-sm text-blue-600 hover:text-blue-700">
          View full audit →
        </a>
      )}
    </div>
  );
}
