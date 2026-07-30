import Link from 'next/link';
import { motion } from 'framer-motion';
import { CheckIcon } from '@heroicons/react/24/outline';
import { fadeUp } from './animations';

export interface Plan {
  name: string;
  monthlyPrice: number | null;
  annualPrice: number | null;
  customPriceLabel?: string;
  tagline: string;
  highlight?: string;
  features: string[];
  ctaLabel: string;
  ctaHref: string;
  featured?: boolean;
}

interface PricingCardProps {
  plan: Plan;
  billing: 'monthly' | 'annual';
}

export default function PricingCard({ plan, billing }: PricingCardProps) {
  const price = billing === 'annual' ? plan.annualPrice : plan.monthlyPrice;

  return (
    <motion.div
      variants={fadeUp}
      className={`relative flex h-full flex-col rounded-xl bg-white p-8 ${
        plan.featured
          ? 'border-2 border-brand-primary shadow-xl lg:scale-[1.03]'
          : 'border border-gray-200'
      }`}
    >
      {plan.featured ? (
        <span className="absolute -top-3 right-6 rounded-full bg-brand-primary px-3 py-1 text-xs font-semibold text-white">
          Most Popular
        </span>
      ) : null}

      <h3 className="text-sm font-semibold uppercase tracking-[0.18em] text-gray-500">{plan.name}</h3>
      <p className="mt-2 text-base text-gray-600">{plan.tagline}</p>

      <div className="mt-6 flex items-baseline gap-1">
        {price === null ? (
          <span className="text-4xl font-bold tracking-tight text-gray-900">
            {plan.customPriceLabel ?? 'Custom'}
          </span>
        ) : (
          <>
            <span className="text-5xl font-bold tracking-tight text-gray-900">${price}</span>
            <span className="text-base text-gray-500">/month</span>
          </>
        )}
      </div>
      {price !== null && billing === 'annual' ? (
        <p className="mt-1 text-sm text-gray-500">Billed annually · save 20%</p>
      ) : null}

      {plan.highlight ? <p className="mt-4 text-sm font-medium text-brand-primary">{plan.highlight}</p> : null}

      <ul className="mt-8 flex-1 space-y-3">
        {plan.features.map((feature) => (
          <li key={feature} className="flex items-start gap-3">
            <CheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-status-ready" aria-hidden="true" />
            <span className="text-base text-gray-600">{feature}</span>
          </li>
        ))}
      </ul>

      <Link
        href={plan.ctaHref}
        className={`mt-8 block rounded-lg px-5 py-3 text-center text-sm font-semibold transition-colors ${
          plan.featured
            ? 'bg-brand-primary text-white hover:bg-blue-700'
            : 'border border-gray-300 text-gray-900 hover:border-brand-primary hover:text-brand-primary'
        }`}
      >
        {plan.ctaLabel}
      </Link>
    </motion.div>
  );
}
