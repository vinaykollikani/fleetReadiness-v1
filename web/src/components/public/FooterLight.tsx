import Link from 'next/link';
import Logo from './Logo';

const PRODUCT_LINKS = [
  { label: 'Features', href: '/#features' },
  { label: 'Pricing', href: '/#pricing' },
  { label: 'Changelog', href: '#' },
  { label: 'Roadmap', href: '#' },
];

const COMPANY_LINKS = [
  { label: 'About', href: '/about' },
  { label: 'Blog', href: '#' },
  { label: 'Careers', href: '#' },
  { label: 'Contact', href: '/contact' },
];

const LEGAL_LINKS = [
  { label: 'Privacy Policy', href: '/privacy' },
  { label: 'Terms of Service', href: '/terms' },
  { label: 'Security', href: '#' },
  { label: 'Cookie Policy', href: '#' },
];

const SOCIAL_LINKS = [
  {
    label: 'X',
    href: '#',
    path: 'M18.9 2.3h3.3l-7.2 8.2 8.4 11.2h-6.6l-5.2-6.8-5.9 6.8H2.4l7.7-8.8L2 2.3h6.8l4.7 6.2 5.4-6.2Zm-1.2 17.7h1.8L7.4 4.1H5.5l12.2 15.9Z',
  },
  {
    label: 'LinkedIn',
    href: '#',
    path: 'M6.9 21.5H3.1V9.2h3.8v12.3ZM5 7.5A2.2 2.2 0 1 1 5 3a2.2 2.2 0 0 1 0 4.5Zm16.5 14h-3.8v-6c0-1.4 0-3.3-2-3.3s-2.3 1.6-2.3 3.2v6.1H9.6V9.2h3.6v1.7h.1a4 4 0 0 1 3.6-2c3.8 0 4.5 2.5 4.5 5.8v6.8Z',
  },
  {
    label: 'GitHub',
    href: '#',
    path: 'M12 2a10 10 0 0 0-3.2 19.5c.5.1.7-.2.7-.5v-1.8c-2.8.6-3.4-1.3-3.4-1.3-.4-1.2-1.1-1.5-1.1-1.5-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.6 2.4 1.1 3 .9.1-.7.4-1.1.6-1.4-2.2-.3-4.6-1.1-4.6-5 0-1.1.4-2 1-2.7-.1-.3-.4-1.3.1-2.7 0 0 .8-.3 2.7 1a9.4 9.4 0 0 1 5 0c1.9-1.3 2.7-1 2.7-1 .5 1.4.2 2.4.1 2.7.6.7 1 1.6 1 2.7 0 3.9-2.4 4.7-4.6 5 .4.3.7 1 .7 2v2.9c0 .3.2.6.7.5A10 10 0 0 0 12 2Z',
  },
];

function FooterColumn({ title, links }: { title: string; links: { label: string; href: string }[] }) {
  return (
    <div>
      <h3 className="text-sm font-semibold uppercase tracking-wider text-white">{title}</h3>
      <ul className="mt-4 space-y-3">
        {links.map((link) => (
          <li key={link.label}>
            <Link href={link.href} className="text-sm text-gray-400 transition-colors hover:text-white">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function FooterLight() {
  return (
    <footer className="bg-slate-900">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-10 lg:grid-cols-4">
          <div className="col-span-2 lg:col-span-1">
            <Logo variant="dark" />
            <p className="mt-4 max-w-xs text-sm text-gray-400">
              The operations layer for modern mixed fleets.
            </p>
            <div className="mt-6 flex items-center gap-4">
              {SOCIAL_LINKS.map((social) => (
                <a
                  key={social.label}
                  href={social.href}
                  aria-label={social.label}
                  className="text-gray-400 transition-colors hover:text-white"
                >
                  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-5 w-5">
                    <path d={social.path} />
                  </svg>
                </a>
              ))}
            </div>
            <p className="mt-6 text-sm text-gray-500">© 2026 Fleet Readiness. All rights reserved.</p>
          </div>

          <FooterColumn title="Product" links={PRODUCT_LINKS} />
          <FooterColumn title="Company" links={COMPANY_LINKS} />
          <FooterColumn title="Legal" links={LEGAL_LINKS} />
        </div>
      </div>

      <div className="border-t border-slate-800">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-4 px-4 py-6 sm:flex-row sm:justify-between sm:px-6 lg:px-8">
          <p className="text-sm text-gray-500">Made with ♥ for fleet operators worldwide</p>
          <span className="rounded-full bg-slate-800 px-3 py-1 text-xs font-medium text-gray-400">
            SOC 2 Type II Compliant
          </span>
        </div>
      </div>
    </footer>
  );
}
