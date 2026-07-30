interface LogoProps {
  /** `dark` renders white text for use on the slate-900 hero/footer. */
  variant?: 'light' | 'dark';
  className?: string;
}

export default function Logo({ variant = 'light', className = '' }: LogoProps) {
  const textColor = variant === 'dark' ? 'text-white' : 'text-brand-primary';
  const markColor = variant === 'dark' ? 'text-white' : 'text-brand-primary';

  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={`h-7 w-7 shrink-0 ${markColor}`}
      >
        <path
          d="M12 2.25 4.5 5.25v6.06c0 4.62 3.13 8.94 7.5 10.44 4.37-1.5 7.5-5.82 7.5-10.44V5.25L12 2.25Z"
          fill="currentColor"
          fillOpacity="0.14"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="m8.75 11.9 2.4 2.45 4.35-4.6"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className={`text-lg font-bold tracking-tight ${textColor}`}>Fleet Readiness</span>
    </span>
  );
}
