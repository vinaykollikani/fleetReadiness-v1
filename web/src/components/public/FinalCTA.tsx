import Link from 'next/link';
import { motion } from 'framer-motion';

const reveal = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 30 } },
} as const;

const stagger = { hidden: {}, visible: { transition: { staggerChildren: 0.08 } } };

export default function FinalCTA() {
  return (
    <section className="relative overflow-hidden bg-black py-32 sm:py-40">
      {/* Orb */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-[800px] w-[800px] max-w-[150vw] -translate-x-1/2 -translate-y-1/2 blur-[80px]"
        style={{ background: 'radial-gradient(circle, rgba(37,99,235,0.12) 0%, transparent 70%)' }}
      />
      <div aria-hidden="true" className="bg-dot-grid pointer-events-none absolute inset-0 opacity-50" />

      <motion.div
        variants={stagger}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.3 }}
        className="relative z-10 mx-auto flex max-w-3xl flex-col items-center px-5 text-center sm:px-8"
      >
        <motion.span
          variants={reveal}
          className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-zinc-400 backdrop-blur"
        >
          Get started in 10 minutes
        </motion.span>

        <motion.h2
          variants={reveal}
          className="text-gradient-hero mt-8 text-[38px] font-bold leading-[1.05] tracking-[-0.03em] sm:text-5xl lg:text-[64px]"
        >
          Ready to run your
          <br />
          fleet at 100%?
        </motion.h2>

        <motion.p variants={reveal} className="mt-6 text-[17px] leading-relaxed text-zinc-500 sm:text-lg">
          Join 50+ operations teams who retired their spreadsheets.
        </motion.p>

        <motion.div variants={reveal} className="mt-10 flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row">
          <Link
            href="/signup"
            className="w-full rounded-xl bg-white px-8 py-4 text-center text-base font-semibold text-black transition-colors duration-200 hover:bg-zinc-200 sm:w-auto"
            style={{ boxShadow: '0 0 40px rgba(255,255,255,0.1)' }}
          >
            Start free trial →
          </Link>
          <Link
            href="/contact"
            className="w-full rounded-xl border border-white/10 px-8 py-4 text-center text-base text-zinc-400 transition-colors duration-200 hover:border-white/20 hover:text-white sm:w-auto"
          >
            Talk to sales
          </Link>
        </motion.div>

        <motion.p variants={reveal} className="mt-8 text-sm text-zinc-600">
          No credit card required · Cancel anytime · Setup in 10 minutes
        </motion.p>
      </motion.div>
    </section>
  );
}
