import Badge from './Badge';
import { CASE_STATUS_META } from '@/lib/cases';
import { WORK_ORDER_STATUS_META } from '@/lib/workOrders';
import type { CaseStatus } from '@/types/case';
import type { WorkOrderStatus } from '@/types/workOrder';

interface CaseStatusBadgeProps {
  variant: 'case';
  status: CaseStatus;
  size?: 'sm' | 'lg';
}

interface WorkOrderStatusBadgeProps {
  variant: 'workOrder';
  status: WorkOrderStatus;
  size?: 'sm' | 'lg';
}

type StatusBadgeProps = CaseStatusBadgeProps | WorkOrderStatusBadgeProps;

export default function StatusBadge(props: StatusBadgeProps) {
  const meta = props.variant === 'case' ? CASE_STATUS_META[props.status] : WORK_ORDER_STATUS_META[props.status];
  return (
    <Badge className={meta.badge} size={props.size}>
      {meta.label}
    </Badge>
  );
}
