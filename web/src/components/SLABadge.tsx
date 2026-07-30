import { formatSlaText, slaTextClass } from '@/lib/cases';
import type { SlaStatus } from '@/types/case';

interface SLABadgeProps {
  slaDueAt: string | null;
  slaStatus: SlaStatus;
}

export default function SLABadge({ slaDueAt, slaStatus }: SLABadgeProps) {
  return <span className={`text-sm ${slaTextClass(slaStatus.status)}`}>{formatSlaText(slaDueAt, slaStatus.status, slaStatus.hoursRemaining)}</span>;
}
