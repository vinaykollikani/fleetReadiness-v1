import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import { fadeUp, viewportOnce } from './animations';

export default function CTABanner() {
  return (
    <section className="bg-brand-primary py-20 sm:py-24">
      <motion.div
        variants={fadeUp}
        initial="hidden"
        whileInView="visible"
        viewport={viewportOnce}
        className="mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8"
      >
        <h2 className="text-3xl font-bold leading-tight tracking-tight text-white sm:text-[40px]">
          Ready to get your fleet under control?
        </h2>
        <p className="mt-5 text-lg text-blue-100">
          Join 50+ operations teams who replaced spreadsheets with Fleet Readiness.
        </p>

        <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
          <Link
            href="/signup"
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-white px-7 py-3.5 text-base font-semibold text-brand-primary transition-colors hover:bg-blue-50 sm:w-auto"
          >
            Start Free Trial
            <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/contact"
            className="inline-flex w-full items-center justify-center rounded-lg bg-blue-800 px-7 py-3.5 text-base font-semibold text-white transition-colors hover:bg-blue-900 sm:w-auto"
          >
            Schedule a Demo
          </Link>
        </div>

        <p className="mt-8 text-sm text-white/90">
          No credit card required · Setup in under 10 minutes · Cancel anytime
        </p>
      </motion.div>
    </section>
  );
}
