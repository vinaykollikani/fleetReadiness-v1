import { motion } from 'framer-motion';
import { CheckIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { fadeUp, viewportOnce } from './animations';

const PROBLEMS = [
  'Asset status buried in emails and Slack',
  'No visibility into SLA breaches',
  'Technician assignments done manually',
  'Compliance reports take days to compile',
  'No audit trail for field repairs',
  'Spare parts stockouts discovered too late',
];

const SOLUTIONS = [
  'Real-time fleet readiness at a glance',
  'Automated SLA tracking with alerts',
  'Smart technician assignment by skill',
  'One-click compliance exports',
  'Immutable audit trail on every action',
  'Live inventory with reorder alerts',
];

export default function ProblemSolution() {
  return (
    <section className="bg-gray-50 py-20 sm:py-28">
      <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:px-8">
        <motion.div variants={fadeUp} initial="hidden" whileInView="visible" viewport={viewportOnce}>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-status-down">The Problem</p>
          <h2 className="mt-4 text-3xl font-bold leading-tight tracking-tight text-gray-900 sm:text-[40px]">
            Spreadsheets aren&apos;t a maintenance strategy.
          </h2>
          <ul className="mt-8 space-y-4">
            {PROBLEMS.map((item) => (
              <li key={item} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-50">
                  <XMarkIcon className="h-4 w-4 text-status-down" aria-hidden="true" />
                </span>
                <span className="text-lg text-gray-600">{item}</span>
              </li>
            ))}
          </ul>
        </motion.div>

        <motion.div variants={fadeUp} initial="hidden" whileInView="visible" viewport={viewportOnce}>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-status-ready">The Solution</p>
          <h2 className="mt-4 text-3xl font-bold leading-tight tracking-tight text-gray-900 sm:text-[40px]">
            One platform for the complete repair lifecycle.
          </h2>
          <ul className="mt-8 space-y-4">
            {SOLUTIONS.map((item) => (
              <li key={item} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-50">
                  <CheckIcon className="h-4 w-4 text-status-ready" aria-hidden="true" />
                </span>
                <span className="text-lg text-gray-600">{item}</span>
              </li>
            ))}
          </ul>
        </motion.div>
      </div>
    </section>
  );
}
