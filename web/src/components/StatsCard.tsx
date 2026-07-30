import { ReactNode } from 'react';
import Link from 'next/link';

interface StatsCardProps {
  label: string;
  value: ReactNode;
  href?: string;
  valueClassName?: string;
  icon?: ReactNode;
}

export default function StatsCard({ label, value, href, valueClassName = 'text-gray-900', icon }: StatsCardProps) {
  const content = (
    <div className="bg-white rounded-lg shadow border border-gray-200 p-4 h-full">
      <div className="flex items-center justify-between mb-1">
        <p className="text-sm font-medium text-gray-500">{label}</p>
        {icon}
      </div>
      <p className={`text-2xl font-bold ${valueClassName}`}>{value}</p>
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block hover:shadow-md transition-shadow rounded-lg">
        {content}
      </Link>
    );
  }

  return content;
}
