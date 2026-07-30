import { ReactNode } from 'react';

interface BadgeProps {
  className: string;
  children: ReactNode;
  size?: 'sm' | 'lg';
}

export default function Badge({ className, children, size = 'sm' }: BadgeProps) {
  const sizeClasses = size === 'lg' ? 'px-3 py-1 text-sm' : 'px-2.5 py-0.5 text-xs';
  return <span className={`inline-flex items-center rounded-full font-medium ${sizeClasses} ${className}`}>{children}</span>;
}
