import { motion } from 'framer-motion';
import {
  ArchiveBoxIcon,
  ChartBarIcon,
  ClipboardDocumentListIcon,
  ExclamationTriangleIcon,
  ShieldCheckIcon,
  UsersIcon,
} from '@heroicons/react/24/outline';
import FeatureCard from './FeatureCard';
import SectionHeading from './SectionHeading';
import { stagger, viewportOnce } from './animations';

const FEATURES = [
  {
    icon: ChartBarIcon,
    title: 'Real-Time Fleet Status',
    body: "See every asset's status — Ready, Caution, or Down — at a glance. KPIs update live. SLA breaches surface automatically.",
  },
  {
    icon: ExclamationTriangleIcon,
    title: 'Mobile Defect Reporting',
    body: 'Technicians report defects in the field with photos. Defects flow directly into maintenance cases — no email required.',
  },
  {
    icon: ClipboardDocumentListIcon,
    title: 'Case Lifecycle Management',
    body: 'State machine enforces every step: Open → Assigned → In Progress → Inspection → Complete. Nothing falls through the cracks.',
  },
  {
    icon: UsersIcon,
    title: 'Skill-Based Dispatch',
    body: 'Match technicians to jobs by certification, availability, and workload. The right person gets the right job automatically.',
  },
  {
    icon: ArchiveBoxIcon,
    title: 'Inventory & Reorder Alerts',
    body: 'Track spare parts by location. Reserve parts for work orders. Get alerted before stock runs out — not after.',
  },
  {
    icon: ShieldCheckIcon,
    title: 'Immutable Audit Trail',
    body: 'Every action logged. Every state change timestamped. Export compliance reports in one click. SOC 2 ready.',
  },
];

export default function Features() {
  return (
    <section id="features" className="scroll-mt-16 bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          label="Features"
          title="Everything your team needs. Nothing they don't."
          subtitle="Built for fleet operations managers, maintenance supervisors, and field technicians."
        />

        <motion.div
          variants={stagger}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
        >
          {FEATURES.map((feature) => (
            <FeatureCard key={feature.title} icon={feature.icon} title={feature.title} body={feature.body} />
          ))}
        </motion.div>
      </div>
    </section>
  );
}
