import Link from 'next/link';
import { motion } from 'framer-motion';
import DashboardMockup from './DashboardMockup';

const spring = { type: 'spring', stiffness: 300, damping: 30 } as const;

const container = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.08, delayChildren: 0.05 } },
};

const item = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: spring },
};

export default function HeroSection() {
  return (
    <section className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-black px-5 pb-24 pt-32 sm:px-8">
      {/* Texture stack: dot lattice, blue core glow, fine grain. */}
      <div aria-hidden="true" className="bg-dot-grid pointer-events-none absolute inset-0" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/3 h-[600px] w-[800px] max-w-[140vw] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ background: 'radial-gradient(circle, rgba(37,99,235,0.08) 0%, transparent 70%)' }}
      />
      <div aria-hidden="true" className="bg-noise pointer-events-none absolute inset-0 opacity-[0.03]" />
      {/* Vignette so the dot grid dissolves rather than cutting off at the section edge. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: 'radial-gradient(ellipse 80% 60% at 50% 45%, transparent 0%, #000 100%)' }}
      />

      <motion.div
        variants={container}
        initial="hidden"
        animate="visible"
        className="relative z-10 flex w-full max-w-6xl flex-col items-center"
      >
        {/* Announcement */}
        <motion.div variants={item}>
          <Link
            href="/#features"
            className="group inline-flex items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.04] px-4 py-1.5 text-[13px] text-zinc-300 backdrop-blur transition-colors duration-200 hover:border-white/20"
          >
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-500 opacity-75" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-blue-500" />
            </span>
            Announcing Fleet Readiness v2.0 — Now with AI-powered dispatch
            <span className="text-blue-500 transition-transform duration-200 group-hover:translate-x-0.5">→</span>
          </Link>
        </motion.div>

        {/* Headline */}
        <motion.h1
          variants={item}
          className="text-gradient-hero mt-8 text-center text-[44px] font-bold leading-[1.05] tracking-[-0.03em] sm:text-6xl lg:text-[80px]"
        >
          The maintenance layer
          <br />
          for serious fleet
          <br />
          operations.
        </motion.h1>

        <motion.p
          variants={item}
          className="mt-7 max-w-xl text-center text-[17px] leading-[1.7] text-zinc-400 sm:text-xl"
        >
          Replace spreadsheets, WhatsApp threads, and guesswork with a single platform. From defect to
          resolution — tracked, audited, and done.
        </motion.p>

        {/* CTAs */}
        <motion.div variants={item} className="mt-10 flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row">
          <Link
            href="/signup"
            className="w-full rounded-lg bg-white px-6 py-3 text-center font-medium text-black transition-colors duration-200 hover:bg-zinc-200 sm:w-auto"
          >
            Start free trial →
          </Link>
          <Link
            href="/contact"
            className="w-full rounded-lg border border-white/[0.12] px-6 py-3 text-center text-zinc-400 transition-colors duration-200 hover:border-white/25 hover:text-white sm:w-auto"
          >
            See it live ↗
          </Link>
        </motion.div>

        <motion.p variants={item} className="mt-6 text-center text-sm text-zinc-500">
          No credit card · 14-day trial · Cancel anytime
        </motion.p>

        {/* Product shot */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="mt-20 w-full max-w-5xl"
        >
          <DashboardMockup />
        </motion.div>
      </motion.div>
    </section>
  );
}
