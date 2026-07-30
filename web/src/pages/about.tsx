import { motion } from 'framer-motion';
import { EyeIcon, ShieldCheckIcon, SparklesIcon, UsersIcon } from '@heroicons/react/24/outline';
import PublicLayout from '@/components/public/PublicLayout';
import SectionHeading from '@/components/public/SectionHeading';
import TeamCard from '@/components/public/TeamCard';
import CTABanner from '@/components/public/CTABanner';
import { cardHover, fadeUp, stagger, viewportOnce } from '@/components/public/animations';

const COMPANY_FACTS = [
  { label: 'Founded', value: '2025' },
  { label: 'Team', value: '12 people' },
  { label: 'Customers', value: '50+ operators' },
  { label: 'Assets tracked', value: '10,000+' },
  { label: 'Countries', value: '8' },
  { label: 'HQ', value: 'Bangalore, India' },
];

const VALUES = [
  {
    icon: UsersIcon,
    title: 'Operators First',
    body: 'We build for the people in the field, not the people in the boardroom.',
  },
  {
    icon: EyeIcon,
    title: 'Radical Transparency',
    body: 'Every log entry, every state change, every decision — visible and auditable.',
  },
  {
    icon: SparklesIcon,
    title: 'Opinionated Simplicity',
    body: 'Complex operations deserve simple tools. We make hard things feel obvious.',
  },
  {
    icon: ShieldCheckIcon,
    title: 'Built to Last',
    body: 'We build for reliability. When your fleet is down, so is your business.',
  },
];

const TEAM = [
  {
    name: 'Arjun Mehta',
    role: 'Co-founder & CEO',
    bio: '10 years in fleet operations at Air India and Flipkart. Tired of the spreadsheets.',
    initials: 'AM',
  },
  {
    name: 'Sarah Chen',
    role: 'Co-founder & CTO',
    bio: 'Previously staff engineer at Stripe and Razorpay. Obsessed with reliability.',
    initials: 'SC',
  },
  {
    name: 'Marcus Johnson',
    role: 'Head of Product',
    bio: 'Ex-maintenance supervisor at DHL. Knows what field teams actually need.',
    initials: 'MJ',
  },
  {
    name: 'Priya Sharma',
    role: 'Head of Design',
    bio: 'Designed ops tools at Dunzo and Swiggy. Believes software should be invisible.',
    initials: 'PS',
  },
  {
    name: 'David Osei',
    role: 'Head of Sales',
    bio: 'Built fleet solutions for mining and energy teams across Africa and Asia.',
    initials: 'DO',
  },
  {
    name: 'Elena Vasquez',
    role: 'Head of Customer Success',
    bio: 'Former operations manager. Now helps customers get to 95%+ fleet readiness in 60 days.',
    initials: 'EV',
  },
];

export default function AboutPage() {
  return (
    <PublicLayout
      title="About · Fleet Readiness"
      description="Fleet Readiness was built by operators, for operators — an intelligence layer for teams running mixed fleets of any size."
    >
      {/* Hero */}
      <section className="bg-slate-900 py-20 sm:py-28">
        <motion.div
          variants={fadeUp}
          initial="hidden"
          animate="visible"
          className="mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8"
        >
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-primary">Our Story</p>
          <h1 className="mt-5 text-[40px] font-bold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[64px]">
            Built by operators, for operators.
          </h1>
          <p className="mt-6 text-lg text-gray-400 sm:text-xl">
            We built Fleet Readiness after spending years watching operations teams manage complex fleets with
            spreadsheets, WhatsApp, and hope.
          </p>
        </motion.div>
      </section>

      {/* Mission */}
      <section className="bg-white py-20 sm:py-28">
        <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:px-8">
          <motion.div variants={fadeUp} initial="hidden" whileInView="visible" viewport={viewportOnce}>
            <h2 className="text-3xl font-bold leading-tight tracking-tight text-gray-900 sm:text-[40px]">
              Our Mission
            </h2>
            <div className="mt-6 space-y-5 text-lg leading-relaxed text-gray-600">
              <p>
                Fleet operations are the backbone of modern logistics, energy, agriculture, and defense. Yet most
                teams still rely on tools built for offices, not fields.
              </p>
              <p>
                Fleet Readiness exists to give every operations team — from 5 assets to 5,000 — the same
                intelligence layer that enterprise companies build internally.
              </p>
              <p>
                We believe maintenance shouldn&apos;t be reactive. With the right data, every team can run their
                fleet the way it was meant to be run: efficiently, safely, and at full readiness.
              </p>
            </div>
          </motion.div>

          <motion.div
            variants={fadeUp}
            initial="hidden"
            whileInView="visible"
            viewport={viewportOnce}
            className="h-fit rounded-xl border border-gray-200 bg-gray-50 p-8"
          >
            <dl className="divide-y divide-gray-200">
              {COMPANY_FACTS.map((fact) => (
                <div key={fact.label} className="flex items-baseline justify-between gap-4 py-4 first:pt-0 last:pb-0">
                  <dt className="text-base text-gray-500">{fact.label}</dt>
                  <dd className="text-lg font-semibold text-gray-900">{fact.value}</dd>
                </div>
              ))}
            </dl>
          </motion.div>
        </div>
      </section>

      {/* Values */}
      <section className="bg-gray-50 py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading title="What we believe." />
          <motion.div
            variants={stagger}
            initial="hidden"
            whileInView="visible"
            viewport={viewportOnce}
            className="mt-16 grid gap-6 sm:grid-cols-2"
          >
            {VALUES.map((value) => (
              <motion.div
                key={value.title}
                variants={fadeUp}
                whileHover={cardHover}
                className="h-full rounded-xl border border-gray-200 bg-white p-8"
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-100">
                  <value.icon className="h-8 w-8 text-brand-primary" aria-hidden="true" />
                </span>
                <h3 className="mt-6 text-xl font-semibold text-gray-900">{value.title}</h3>
                <p className="mt-3 text-base leading-relaxed text-gray-600">{value.body}</p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Team */}
      <section className="bg-white py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading title="The team behind Fleet Readiness." subtitle="Small team, big ambitions." />
          <motion.div
            variants={stagger}
            initial="hidden"
            whileInView="visible"
            viewport={viewportOnce}
            className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
          >
            {TEAM.map((member) => (
              <TeamCard key={member.name} {...member} />
            ))}
          </motion.div>
        </div>
      </section>

      <CTABanner />
    </PublicLayout>
  );
}
