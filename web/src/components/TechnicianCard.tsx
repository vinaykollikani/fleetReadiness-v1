import Link from 'next/link';
import { TECHNICIAN_STATUS_META, technicianInitials } from '@/lib/technicians';
import type { TechnicianListItem } from '@/types/technician';

const MAX_SKILLS_SHOWN = 3;

interface TechnicianCardProps {
  technician: TechnicianListItem;
}

export default function TechnicianCard({ technician }: TechnicianCardProps) {
  const statusMeta = TECHNICIAN_STATUS_META[technician.status];
  const shownSkills = technician.skills.slice(0, MAX_SKILLS_SHOWN);
  const extraSkills = technician.skills.length - shownSkills.length;

  return (
    <Link
      href={`/technicians/${technician.id}`}
      className="block rounded-lg border border-gray-200 bg-white p-5 shadow transition hover:shadow-md"
    >
      <div className="mb-3 flex items-center gap-3">
        <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full bg-blue-600 text-base font-semibold text-white">
          {technicianInitials(technician.name)}
        </span>
        <div className="min-w-0">
          <p className="truncate font-semibold text-gray-900">{technician.name ?? 'Unknown'}</p>
          {technician.employee_code && <p className="truncate text-xs text-gray-500">{technician.employee_code}</p>}
        </div>
      </div>

      <div className="mb-3 flex items-center gap-1.5 text-sm text-gray-700">
        <span className={`h-2 w-2 rounded-full ${statusMeta.dot}`} />
        {statusMeta.label}
      </div>

      {technician.skills.length > 0 && (
        <div className="mb-3">
          <p className="mb-1.5 text-xs font-medium uppercase text-gray-500">Skills</p>
          <div className="flex flex-wrap gap-1.5">
            {shownSkills.map((skill) => (
              <span key={skill} className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
                {skill}
              </span>
            ))}
            {extraSkills > 0 && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-500">+{extraSkills} more</span>}
          </div>
        </div>
      )}

      <p className="text-sm text-gray-600">
        Active Jobs: <span className="font-medium text-gray-900">{technician.current_workload}</span>
      </p>
    </Link>
  );
}
