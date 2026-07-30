import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { technicianApi } from '@/services/technicianApi';

interface TechnicianOption {
  id: string;
  name?: string;
  status: string;
  current_workload: number;
}

interface TechnicianSelectorProps {
  accessToken: string;
  /** Required skill for the case/work order being assigned, if any. Falls back to the
   * general "available" technician list when omitted, since the skill-matching
   * endpoint requires a skill_name. */
  skillName?: string;
  value: string | null;
  onChange: (technicianId: string, technicianName: string) => void;
}

export default function TechnicianSelector({ accessToken, skillName, value, onChange }: TechnicianSelectorProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);

  const candidatesQuery = useQuery({
    queryKey: ['technicians', 'candidates', skillName ?? null],
    queryFn: async (): Promise<TechnicianOption[]> =>
      skillName ? technicianApi.available(accessToken, { skillName }) : technicianApi.list(accessToken, {}),
    enabled: Boolean(accessToken),
    staleTime: 30_000,
  });

  const candidates: TechnicianOption[] = useMemo(() => candidatesQuery.data ?? [], [candidatesQuery.data]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return candidates;
    return candidates.filter((technician) => (technician.name ?? '').toLowerCase().includes(term));
  }, [candidates, query]);

  const selected = candidates.find((technician) => technician.id === value);

  return (
    <div className="relative">
      <label htmlFor="technician-selector" className="block text-sm font-medium text-gray-700 mb-1">
        Assign to technician
      </label>
      <input
        id="technician-selector"
        role="combobox"
        aria-expanded={open}
        aria-controls="technician-selector-listbox"
        autoComplete="off"
        value={open ? query : selected?.name ?? ''}
        onFocus={() => {
          setOpen(true);
          setQuery('');
        }}
        onChange={(event) => setQuery(event.target.value)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Search technician name…"
        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
      />

      {open && (
        <ul id="technician-selector-listbox" className="absolute z-10 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-gray-200 bg-white shadow-lg">
          {candidatesQuery.isLoading && <li className="px-3 py-2 text-sm text-gray-500">Loading technicians…</li>}
          {!candidatesQuery.isLoading && filtered.length === 0 && (
            <li className="px-3 py-2 text-sm text-gray-500">No matching technicians</li>
          )}
          {filtered.map((technician) => (
            <li key={technician.id}>
              <button
                type="button"
                onMouseDown={(event) => {
                  event.preventDefault();
                  onChange(technician.id, technician.name ?? 'Unknown');
                  setOpen(false);
                }}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-gray-50"
              >
                <span className="font-medium text-gray-900">{technician.name ?? 'Unknown'}</span>
                <span className="text-xs text-gray-500">
                  {technician.status} · {technician.current_workload} active
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
