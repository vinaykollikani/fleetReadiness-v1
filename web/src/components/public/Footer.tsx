import Link from 'next/link';

const COLUMNS = [
  {
    title: 'Product',
    links: [
      { label: 'Features', href: '/#features' },
      { label: 'Pricing', href: '/#pricing' },
      { label: 'Changelog', href: '#' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About', href: '/about' },
      { label: 'Blog', href: '#' },
      { label: 'Careers', href: '#' },
      { label: 'Contact', href: '/contact' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Privacy', href: '/privacy' },
      { label: 'Terms', href: '/terms' },
      { label: 'Security', href: '#' },
    ],
  },
];

export default function Footer() {
  return (
    <footer className="border-t border-[#111111] bg-black">
      <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8">
        <div className="grid grid-cols-2 gap-10 lg:grid-cols-4">
          <div className="col-span-2 lg:col-span-1">
            <span className="inline-flex items-center gap-2">
              <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="h-5 w-5">
                <path
                  d="M10 1.5 3 4.75v5.02c0 3.9 2.8 7.5 7 8.73 4.2-1.23 7-4.83 7-8.73V4.75L10 1.5Z"
                  stroke="#2563eb"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
                <path
                  d="m7.2 9.9 2.05 2.1L13 8.2"
                  stroke="#2563eb"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="text-[15px] font-semibold tracking-tight text-white">Fleet Readiness</span>
            </span>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-zinc-500">
              The maintenance layer for modern fleet operations.
            </p>
          </div>

          {COLUMNS.map((column) => (
            <div key={column.title}>
              <h3 className="text-[11px] font-medium uppercase tracking-widest text-zinc-600">{column.title}</h3>
              <ul className="mt-4 space-y-3">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link href={link.href} className="text-sm text-zinc-500 transition-colors duration-200 hover:text-zinc-300">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 flex flex-col items-start gap-4 border-t border-[#111111] pt-8 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[13px] text-zinc-600">© 2026 Fleet Readiness Technologies</p>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1f1f1f] bg-[#111111] px-3 py-1 text-xs text-zinc-400">
            <span aria-hidden="true">🛡</span>
            SOC 2 Type II
          </span>
        </div>
      </div>
    </footer>
  );
}
