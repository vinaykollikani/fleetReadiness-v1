import { useState } from 'react';
import { motion } from 'framer-motion';
import PricingCard, { type Plan } from './PricingCard';
import SectionHeading from './SectionHeading';
import { fadeUp, stagger, viewportOnce } from './animations';

const PLANS: Plan[] = [
  {
    name: 'Starter',
    monthlyPrice: 49,
    annualPrice: 39,
    tagline: 'For small fleets, getting started',
    highlight: 'Perfect for teams starting out',
    features: [
      'Up to 50 assets',
      '5 user seats',
      'Defect reporting + photo upload',
      'Maintenance case management',
      'Basic dashboard',
      'Email support',
    ],
    ctaLabel: 'Start Free Trial',
    ctaHref: '/signup',
  },
  {
    name: 'Professional',
    monthlyPrice: 149,
    annualPrice: 119,
    tagline: 'For growing operations',
    features: [
      'Up to 500 assets',
      '25 user seats',
      'Everything in Starter',
      'Work order management',
      'Inventory tracking',
      'Technician performance metrics',
      'Audit log + compliance export',
      'Mobile app (iOS + Android)',
      'Priority support',
    ],
    ctaLabel: 'Start Free Trial',
    ctaHref: '/signup',
    featured: true,
  },
  {
    name: 'Enterprise',
    monthlyPrice: null,
    annualPrice: null,
    customPriceLabel: 'Custom',
    tagline: 'For large-scale fleets',
    features: [
      'Unlimited assets',
      'Unlimited users',
      'Everything in Professional',
      'SSO / SAML',
      'Custom integrations',
      'Dedicated SLA',
      'Onboarding + training',
      'SLA guarantee',
      '24/7 support',
    ],
    ctaLabel: 'Contact Sales',
    ctaHref: '/contact',
  },
];

export default function Pricing() {
  const [billing, setBilling] = useState<'monthly' | 'annual'>('monthly');

  return (
    <section id="pricing" className="scroll-mt-16 bg-gray-50 py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          label="Pricing"
          title="Simple, transparent pricing."
          subtitle="Start free. Scale as you grow. No hidden fees."
        />

        <motion.div
          variants={fadeUp}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          className="mt-10 flex justify-center"
        >
          <div className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white p-1">
            {(['monthly', 'annual'] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setBilling(option)}
                aria-pressed={billing === option}
                className={`flex items-center gap-2 rounded-md px-4 py-2 text-sm font-semibold capitalize transition-colors ${
                  billing === option ? 'bg-brand-primary text-white' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {option}
                {option === 'annual' ? (
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      billing === 'annual' ? 'bg-blue-700 text-white' : 'bg-emerald-50 text-status-ready'
                    }`}
                  >
                    20% off
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        </motion.div>

        <motion.div
          variants={stagger}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          className="mt-14 grid items-stretch gap-6 lg:grid-cols-3 lg:gap-8"
        >
          {PLANS.map((plan) => (
            <PricingCard key={plan.name} plan={plan} billing={billing} />
          ))}
        </motion.div>

        <p className="mt-12 text-center text-sm text-gray-500">
          All plans include a 14-day free trial. No credit card required.
        </p>
      </div>
    </section>
  );
}
