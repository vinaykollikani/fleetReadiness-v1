import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { technicianApi } from '@/services/technicianApi';
import type { PerformancePeriod } from '@/types/technician';

interface PerformanceMetricsProps {
  accessToken: string;
  technicianId: string;
}

const PERIOD_OPTIONS: { value: PerformancePeriod; label: string }[] = [
  { value: 'last_30_days', label: '30 Days' },
  { value: 'last_90_days', label: '90 Days' },
  { value: 'all_time', label: 'All Time' },
];

export default function PerformanceMetrics({ accessToken, technicianId }: PerformanceMetricsProps) {
  const [period, setPeriod] = useState<PerformancePeriod>('all_time');

  const performanceQuery = useQuery({
    queryKey: ['technician', technicianId, 'performance', period],
    queryFn: () => technicianApi.performance(accessToken, technicianId, period),
    enabled: Boolean(accessToken && technicianId),
  });

  const data = performanceQuery.data;

  return (
    <div>
      <div className="mb-4 inline-flex rounded-lg border border-gray-200 bg-white p-1">
        {PERIOD_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setPeriod(option.value)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
              period === option.value ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {performanceQuery.isLoading && <div className="h-24 animate-pulse rounded-lg bg-gray-100" />}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-lg border border-gray-200 bg-white p-4 shadow">
              <p className="text-xs font-medium uppercase text-gray-500">Total Completed</p>
              <p className="mt-1 text-2xl font-bold text-gray-900">{data.total_completed}</p>
            </div>
            <div className="rounded-lg border border-gray-200 bg-white p-4 shadow">
              <p className="text-xs font-medium uppercase text-gray-500">Avg Hours</p>
              <p className="mt-1 text-2xl font-bold text-gray-900">{data.avg_completion_hours != null ? data.avg_completion_hours.toFixed(1) : '—'}</p>
            </div>
            <div className="rounded-lg border border-gray-200 bg-white p-4 shadow">
              <p className="text-xs font-medium uppercase text-gray-500">Fix Rate</p>
              <p className="mt-1 text-2xl font-bold text-gray-900">{data.first_time_fix_rate.toFixed(1)}%</p>
            </div>
            <div className="rounded-lg border border-gray-200 bg-white p-4 shadow">
              <p className="text-xs font-medium uppercase text-gray-500">Active Orders</p>
              <p className="mt-1 text-2xl font-bold text-gray-900">{data.active_orders}</p>
            </div>
          </div>

          {data.expiring_certifications.length > 0 && (
            <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4">
              <p className="mb-2 text-sm font-semibold text-amber-800">
                {data.expiring_certifications.length} certification{data.expiring_certifications.length === 1 ? '' : 's'} expire within 30 days
              </p>
              <ul className="space-y-1 text-sm text-amber-800">
                {data.expiring_certifications.map((cert) => (
                  <li key={cert.skill_name} className="flex justify-between">
                    <span>{cert.skill_name}</span>
                    <span>
                      {new Date(cert.expiry_date).toLocaleDateString()} · {cert.days_remaining} days
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
