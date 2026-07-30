import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import DashboardMockup from './DashboardMockup';
import { fadeUp, heroStagger } from './animations';

const TRUST_BADGES = ['🔒 SOC 2 Compliant', '✓ No credit card required', '✓ 14-day free trial', '🌍 Multi-tenant'];

export default function Hero() {
  return (
    <section className="relative overflow-hidden bg-slate-900">
      <div className="mx-auto max-w-7xl px-4 pb-0 pt-20 sm:px-6 sm:pt-28 lg:px-8">
        <motion.div variants={heroStagger} initial="hidden" animate="visible" className="text-center">
          <motion.div variants={fadeUp}>
            <span className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-800/60 px-4 py-1.5 text-sm text-gray-300">
              <span className="text-brand-primary" aria-hidden="true">
                ✦
              </span>
              Trusted by 50+ fleet operators worldwide
            </span>
          </motion.div>

          <motion.h1
            variants={fadeUp}
            className="mx-auto mt-8 max-w-4xl text-[40px] font-bold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[64px]"
          >
            Stop Managing Chaos.
            <br />
            Start Managing Fleets.
          </motion.h1>

          <motion.p variants={fadeUp} className="mx-auto mt-6 max-w-2xl text-lg text-gray-400 sm:text-[22px] sm:leading-9">
            Fleet Readiness is the maintenance intelligence platform for operators of drones, vehicles,
            generators, and mixed fleets. From defect to resolution — in one place.
          </motion.p>

          <motion.div variants={fadeUp} className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
            <Link
              href="/signup"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand-primary px-7 py-3.5 text-base font-semibold text-white transition-colors hover:bg-blue-700 sm:w-auto"
            >
              Start Free Trial
              <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/contact"
              className="inline-flex w-full items-center justify-center rounded-lg border border-slate-600 px-7 py-3.5 text-base font-semibold text-white transition-colors hover:bg-slate-800 sm:w-auto"
            >
              Watch Demo
            </Link>
          </motion.div>

          <motion.div
            variants={fadeUp}
            className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-gray-400"
          >
            {TRUST_BADGES.map((badge) => (
              <span key={badge}>{badge}</span>
            ))}
          </motion.div>

          <motion.div variants={fadeUp} className="relative mt-16 sm:mt-20">
            <div className="mx-auto max-w-5xl">
              <DashboardMockup />
            </div>
            {/* Softens the mockup's bottom edge into the section below. Kept shallow so the
                KPI strip stays legible rather than washing out under the gradient. */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 -bottom-10 h-24 bg-gradient-to-t from-slate-900 via-slate-900/60 to-transparent"
            />
          </motion.div>
        </motion.div>
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-24 h-[420px] w-[820px] max-w-full -translate-x-1/2 rounded-full bg-brand-primary/15 blur-[140px]"
      />
      <div className="h-16 bg-slate-900 sm:h-24" />
    </section>
  );
}
