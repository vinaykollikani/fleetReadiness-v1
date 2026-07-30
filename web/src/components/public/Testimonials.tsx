import { motion } from 'framer-motion';

const TESTIMONIALS = [
  {
    quote: 'We cut MTTR by 34% in Q1. The SLA tracking paid for itself in week two.',
    name: 'James Okafor',
    role: 'Fleet Director',
    company: 'AeroCorp',
    initials: 'JO',
    gradient: 'linear-gradient(135deg, #667eea, #764ba2)',
  },
  {
    quote:
      'Finally something that works for technicians in the field, not just managers in an office.',
    name: 'Priya Raman',
    role: 'Maintenance Supervisor',
    company: 'SkyOps',
    initials: 'PR',
    gradient: 'linear-gradient(135deg, #2563eb, #10b981)',
  },
  {
    quote: 'Compliance audit used to take 3 days. Now it takes 20 minutes.',
    name: 'Diego Vargas',
    role: 'Compliance Officer',
    company: 'LogiFleet',
    initials: 'DV',
    gradient: 'linear-gradient(135deg, #f59e0b, #ef4444)',
  },
];

const reveal = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 30 } },
} as const;

const stagger = { hidden: {}, visible: { transition: { staggerChildren: 0.1 } } };

export default function Testimonials() {
  return (
    <section className="border-y border-[#111111] bg-black py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <motion.h2
          variants={reveal}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.5 }}
          className="text-center text-[30px] font-bold tracking-[-0.02em] text-white sm:text-[40px]"
        >
          What operators say.
        </motion.h2>

        <motion.div
          variants={stagger}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-3"
        >
          {TESTIMONIALS.map((testimonial) => (
            <motion.figure
              key={testimonial.name}
              variants={reveal}
              className="flex h-full flex-col rounded-2xl border border-[#1a1a1a] bg-[#0a0a0a] p-8 transition-colors duration-200 hover:border-[#2a2a2a]"
            >
              <div className="text-sm tracking-wide text-amber-400" aria-label="Rated 5 out of 5">
                ★★★★★
              </div>

              <blockquote className="mt-5 flex-1 text-[17px] italic leading-[1.7] text-zinc-300">
                {testimonial.quote}
              </blockquote>

              <figcaption className="mt-8 flex items-center gap-3">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold text-white"
                  style={{ background: testimonial.gradient }}
                >
                  {testimonial.initials}
                </span>
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-white">{testimonial.name}</p>
                  <p className="truncate text-sm text-zinc-500">
                    {testimonial.role}, {testimonial.company}
                  </p>
                </div>
              </figcaption>
            </motion.figure>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
