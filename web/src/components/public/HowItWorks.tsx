import { Fragment } from 'react';
import { motion } from 'framer-motion';
import {
  CameraIcon,
  CheckBadgeIcon,
  DocumentTextIcon,
  WrenchScrewdriverIcon,
} from '@heroicons/react/24/outline';

const STEPS = [
  {
    icon: CameraIcon,
    title: 'Report',
    body: 'Defect spotted in field. Photo taken. Submitted in 60 seconds.',
  },
  {
    icon: DocumentTextIcon,
    title: 'Case Created',
    body: 'Manager opens case. Priority set. SLA clock starts.',
  },
  {
    icon: WrenchScrewdriverIcon,
    title: 'Dispatch',
    body: 'Matched technician assigned. Parts reserved. Work order active.',
  },
  {
    icon: CheckBadgeIcon,
    title: 'Verified ✓',
    body: 'QA inspection complete. Asset back online. Audit logged.',
  },
];

const slideIn = {
  hidden: { opacity: 0, x: -24 },
  visible: { opacity: 1, x: 0, transition: { type: 'spring', stiffness: 300, damping: 30 } },
} as const;

const stagger = { hidden: {}, visible: { transition: { staggerChildren: 0.15 } } };

export default function HowItWorks() {
  return (
    <section
      className="py-24 sm:py-32"
      style={{ background: 'linear-gradient(180deg, #000000 0%, #050510 100%)' }}
    >
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <motion.h2
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          className="text-gradient-hero text-center text-[34px] font-bold leading-[1.1] tracking-[-0.02em] sm:text-5xl"
        >
          From broken to ready.
          <br />
          In one workflow.
        </motion.h2>

        <motion.div
          variants={stagger}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          className="mt-16 flex flex-col gap-6 lg:flex-row lg:items-stretch lg:gap-0"
        >
          {STEPS.map((step, index) => (
            <Fragment key={step.title}>
              <motion.div variants={slideIn} className="relative flex-1 overflow-hidden px-1">
                {/* Watermark index */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-4 right-2 font-mono text-[64px] font-bold leading-none text-zinc-900 select-none"
                >
                  {index + 1}
                </span>

                <div className="relative">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#1f1f1f] bg-[#111111]">
                    <step.icon className="h-6 w-6 text-white" aria-hidden="true" />
                  </span>
                  <h3 className="mt-5 text-lg font-semibold tracking-tight text-white">{step.title}</h3>
                  <p className="mt-2 max-w-[26ch] text-[15px] leading-relaxed text-zinc-500">{step.body}</p>
                </div>
              </motion.div>

              {index < STEPS.length - 1 ? (
                <motion.div
                  variants={slideIn}
                  aria-hidden="true"
                  className="flex shrink-0 items-center justify-center lg:w-16 lg:pt-6"
                >
                  {/* Dashed connector: vertical on mobile, horizontal from tablet up. */}
                  <span className="hidden items-center lg:flex">
                    <span className="h-px w-8 border-t border-dashed border-[#1f1f1f]" />
                    <span className="ml-1 text-xs text-zinc-700">→</span>
                  </span>
                  <span className="h-6 w-px border-l border-dashed border-[#1f1f1f] lg:hidden" />
                </motion.div>
              ) : null}
            </Fragment>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
