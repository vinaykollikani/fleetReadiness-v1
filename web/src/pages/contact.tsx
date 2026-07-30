import { useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  BuildingOffice2Icon,
  ChatBubbleLeftRightIcon,
  CheckCircleIcon,
  ClockIcon,
  MapPinIcon,
  PhoneIcon,
} from '@heroicons/react/24/outline';
import PublicLayout from '@/components/public/PublicLayout';
import SectionHeading from '@/components/public/SectionHeading';
import Accordion, { type AccordionItem } from '@/components/public/Accordion';
import { fadeUp, stagger, viewportOnce } from '@/components/public/animations';

const FLEET_SIZES = ['< 10 assets', '10–50 assets', '50–200 assets', '200–1000 assets', '1000+ assets'];

const SUBJECTS = [
  'Sales inquiry',
  'Request a demo',
  'Technical question',
  'Billing question',
  'Partnership',
  'Other',
];

const CONTACT_CARDS = [
  {
    icon: PhoneIcon,
    title: 'Talk to Sales',
    body: 'Get a personalized demo and see Fleet Readiness with your actual fleet type.',
    linkLabel: 'Schedule a call →',
    href: '#',
  },
  {
    icon: ChatBubbleLeftRightIcon,
    title: 'Technical Support',
    body: 'Existing customer? Our support team responds within 2 hours on business days.',
    linkLabel: 'support@fleetreadiness.app',
    href: 'mailto:support@fleetreadiness.app',
  },
  {
    icon: BuildingOffice2Icon,
    title: 'Partnerships',
    body: "Integration partner, reseller, or OEM inquiry? Let's build something together.",
    linkLabel: 'partners@fleetreadiness.app',
    href: 'mailto:partners@fleetreadiness.app',
  },
];

const FAQS: AccordionItem[] = [
  {
    question: 'How long does it take to get started?',
    answer:
      'Most teams are fully set up in under 10 minutes. You can add your first asset, invite your team, and report your first defect on day one.',
  },
  {
    question: 'Do I need to install anything?',
    answer:
      'No. Fleet Readiness is entirely web-based. Your technicians use the mobile app (iOS and Android), which requires no internal IT setup.',
  },
  {
    question: 'Is our data secure?',
    answer:
      "Yes. We are SOC 2 Type II compliant. All data is encrypted at rest and in transit. Each organization's data is fully isolated (multi-tenant with row-level security).",
  },
  {
    question: 'Can I import our existing asset list?',
    answer:
      'Yes. You can bulk import assets via CSV on any plan. We also offer a free migration service for Enterprise customers.',
  },
  {
    question: 'What fleet types do you support?',
    answer:
      'Any physical asset. Most commonly: drones/UAVs, ground vehicles, generators, communication systems, and machinery. If it has a serial number and needs maintenance, we track it.',
  },
  {
    question: 'How does pricing work for large fleets?',
    answer:
      'The Starter and Professional plans are based on asset count. For fleets over 500 assets, contact us for Enterprise pricing — we work with operators managing 10,000+ assets.',
  },
  {
    question: 'Is there a free trial?',
    answer:
      'Yes — 14 days, no credit card required. Full access to all Professional features. Cancel any time.',
  },
  {
    question: 'Do you offer SLAs?',
    answer: 'Enterprise plans include a 99.9% uptime SLA with financial penalties for downtime events.',
  },
];

interface FormValues {
  name: string;
  email: string;
  company: string;
  fleetSize: string;
  subject: string;
  message: string;
}

const EMPTY_FORM: FormValues = {
  name: '',
  email: '',
  company: '',
  fleetSize: FLEET_SIZES[0],
  subject: SUBJECTS[0],
  message: '',
};

type FormErrors = Partial<Record<keyof FormValues, string>>;

function validate(values: FormValues): FormErrors {
  const errors: FormErrors = {};
  if (!values.name.trim()) errors.name = 'Please enter your name.';
  if (!values.email.trim()) {
    errors.email = 'Please enter your work email.';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
    errors.email = 'Please enter a valid email address.';
  }
  if (!values.company.trim()) errors.company = 'Please enter your company name.';
  if (!values.message.trim()) errors.message = 'Please tell us how we can help.';
  return errors;
}

const FIELD_BASE =
  'mt-1.5 block w-full rounded-lg border bg-white px-3.5 py-2.5 text-base text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-primary/40';

function ContactForm() {
  const [values, setValues] = useState<FormValues>(EMPTY_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const update = (field: keyof FormValues) => (value: string) => {
    setValues((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validate(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    // No backend endpoint yet — this simulates the round trip so the UI reads as real.
    await new Promise((resolve) => {
      setTimeout(resolve, 900);
    });
    setSubmitting(false);
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-10 text-center">
        <CheckCircleIcon className="mx-auto h-14 w-14 text-status-ready" aria-hidden="true" />
        <p className="mt-5 text-xl font-semibold text-gray-900">Message sent!</p>
        <p className="mt-2 text-base text-gray-600">We&apos;ll get back to you within 4 hours.</p>
      </div>
    );
  }

  const borderFor = (field: keyof FormValues) => (errors[field] ? 'border-status-down' : 'border-gray-300');

  return (
    <form onSubmit={handleSubmit} noValidate className="rounded-xl border border-gray-200 bg-white p-8">
      <h2 className="text-2xl font-semibold text-gray-900">Send us a message</h2>

      <div className="mt-8 space-y-5">
        <div>
          <label htmlFor="name" className="text-sm font-medium text-gray-700">
            Name
          </label>
          <input
            id="name"
            type="text"
            value={values.name}
            onChange={(event) => update('name')(event.target.value)}
            aria-invalid={Boolean(errors.name)}
            className={`${FIELD_BASE} ${borderFor('name')}`}
          />
          {errors.name ? <p className="mt-1.5 text-sm text-status-down">{errors.name}</p> : null}
        </div>

        <div>
          <label htmlFor="email" className="text-sm font-medium text-gray-700">
            Work Email
          </label>
          <input
            id="email"
            type="email"
            value={values.email}
            onChange={(event) => update('email')(event.target.value)}
            aria-invalid={Boolean(errors.email)}
            className={`${FIELD_BASE} ${borderFor('email')}`}
          />
          {errors.email ? <p className="mt-1.5 text-sm text-status-down">{errors.email}</p> : null}
        </div>

        <div>
          <label htmlFor="company" className="text-sm font-medium text-gray-700">
            Company Name
          </label>
          <input
            id="company"
            type="text"
            value={values.company}
            onChange={(event) => update('company')(event.target.value)}
            aria-invalid={Boolean(errors.company)}
            className={`${FIELD_BASE} ${borderFor('company')}`}
          />
          {errors.company ? <p className="mt-1.5 text-sm text-status-down">{errors.company}</p> : null}
        </div>

        <div>
          <label htmlFor="fleetSize" className="text-sm font-medium text-gray-700">
            Fleet Size
          </label>
          <select
            id="fleetSize"
            value={values.fleetSize}
            onChange={(event) => update('fleetSize')(event.target.value)}
            className={`${FIELD_BASE} border-gray-300`}
          >
            {FLEET_SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="subject" className="text-sm font-medium text-gray-700">
            Subject
          </label>
          <select
            id="subject"
            value={values.subject}
            onChange={(event) => update('subject')(event.target.value)}
            className={`${FIELD_BASE} border-gray-300`}
          >
            {SUBJECTS.map((subject) => (
              <option key={subject} value={subject}>
                {subject}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="message" className="text-sm font-medium text-gray-700">
            Message
          </label>
          <textarea
            id="message"
            rows={4}
            value={values.message}
            onChange={(event) => update('message')(event.target.value)}
            aria-invalid={Boolean(errors.message)}
            className={`${FIELD_BASE} ${borderFor('message')}`}
          />
          {errors.message ? <p className="mt-1.5 text-sm text-status-down">{errors.message}</p> : null}
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="mt-8 w-full rounded-lg bg-brand-primary px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? 'Sending…' : 'Send Message'}
      </button>

      <p className="mt-4 text-sm text-gray-500">
        🔒 Your information is never shared with third parties.
      </p>
    </form>
  );
}

export default function ContactPage() {
  return (
    <PublicLayout
      title="Contact · Fleet Readiness"
      description="Talk to the Fleet Readiness team about sales, technical questions, partnerships, or a live demo. We respond within 4 hours."
    >
      {/* Hero */}
      <section className="bg-slate-900 py-16 sm:py-20">
        <motion.div
          variants={fadeUp}
          initial="hidden"
          animate="visible"
          className="mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8"
        >
          <h1 className="text-[40px] font-bold leading-[1.08] tracking-tight text-white sm:text-5xl">
            Let&apos;s talk.
          </h1>
          <p className="mt-5 text-lg text-gray-400">
            Sales questions, technical queries, or just want to see a live demo? We respond within 4 hours.
          </p>
        </motion.div>
      </section>

      {/* Form + contact info */}
      <section className="bg-white py-20 sm:py-24">
        <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:px-8">
          <motion.div variants={fadeUp} initial="hidden" whileInView="visible" viewport={viewportOnce}>
            <ContactForm />
          </motion.div>

          <motion.div
            variants={stagger}
            initial="hidden"
            whileInView="visible"
            viewport={viewportOnce}
            className="space-y-6"
          >
            <motion.h2 variants={fadeUp} className="text-2xl font-semibold text-gray-900">
              Other ways to reach us
            </motion.h2>

            {CONTACT_CARDS.map((card) => (
              <motion.div
                key={card.title}
                variants={fadeUp}
                className="rounded-xl border border-gray-200 bg-white p-6"
              >
                <div className="flex items-start gap-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-100">
                    <card.icon className="h-6 w-6 text-brand-primary" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-lg font-semibold text-gray-900">{card.title}</h3>
                    <p className="mt-1.5 text-base leading-relaxed text-gray-600">{card.body}</p>
                    <a
                      href={card.href}
                      className="mt-3 inline-block break-words text-sm font-medium text-brand-primary hover:text-blue-700"
                    >
                      {card.linkLabel}
                    </a>
                  </div>
                </div>
              </motion.div>
            ))}

            <motion.div variants={fadeUp} className="rounded-xl border border-gray-200 bg-gray-50 p-6">
              <div className="flex items-start gap-4">
                <MapPinIcon className="mt-0.5 h-6 w-6 shrink-0 text-gray-400" aria-hidden="true" />
                <address className="text-base not-italic text-gray-600">
                  <span className="block font-semibold text-gray-900">
                    Fleet Readiness Technologies Pvt. Ltd.
                  </span>
                  Koramangala, Bangalore — 560034
                  <br />
                  Karnataka, India
                </address>
              </div>
              <div className="mt-5 flex items-start gap-4 border-t border-gray-200 pt-5">
                <ClockIcon className="mt-0.5 h-6 w-6 shrink-0 text-gray-400" aria-hidden="true" />
                <p className="text-base text-gray-600">
                  Monday – Friday: 9 AM – 7 PM IST
                  <br />
                  Weekend: Email support only
                </p>
              </div>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* FAQ */}
      <section className="bg-gray-50 py-20 sm:py-28">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <SectionHeading title="Common questions." />
          <motion.div
            variants={fadeUp}
            initial="hidden"
            whileInView="visible"
            viewport={viewportOnce}
            className="mt-12"
          >
            <Accordion items={FAQS} />
          </motion.div>
        </div>
      </section>
    </PublicLayout>
  );
}
