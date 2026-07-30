import { useEffect, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';

const CARD_BASE =
  'group rounded-2xl border border-[#1a1a1a] bg-[#0a0a0a] p-6 sm:p-8 transition-all duration-200 hover:border-[#2a2a2a] hover:shadow-[0_0_30px_rgba(0,0,0,0.4)]';

const reveal = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 30 } },
} as const;

const stagger = { hidden: {}, visible: { transition: { staggerChildren: 0.07 } } };

function CardHeading({ title, body }: { title: string; body: string }) {
  return (
    <>
      <h3 className="text-[22px] font-semibold tracking-tight text-white">{title}</h3>
      <p className="mt-2 text-[15px] leading-relaxed text-zinc-500">{body}</p>
    </>
  );
}

function Card({ className, children }: { className: string; children: ReactNode }) {
  return (
    <motion.div variants={reveal} className={`${CARD_BASE} ${className}`}>
      {children}
    </motion.div>
  );
}

/* --- Card 1: readiness bars ------------------------------------------------ */

const READINESS = [
  { label: 'Ready', glyph: '●', pct: 85, color: '#10b981' },
  { label: 'Caution', glyph: '▲', pct: 12, color: '#f59e0b' },
  { label: 'Down', glyph: '✕', pct: 3, color: '#ef4444' },
];

function ReadinessCard() {
  return (
    <Card className="flex flex-col lg:col-span-7 lg:row-span-2">
      <CardHeading
        title="Real-Time Fleet Readiness"
        body="Every asset's state, continuously reconciled. Readiness, SLA pressure, and open cases resolve into one number your team can act on."
      />

      <div className="mt-auto space-y-5 pt-10">
        {READINESS.map((row) => (
          <div key={row.label}>
            <div className="flex items-center justify-between text-[13px]">
              <span className="flex items-center gap-2" style={{ color: row.color }}>
                <span className="text-[9px]" aria-hidden="true">
                  {row.glyph}
                </span>
                <span className="text-zinc-400">{row.label}</span>
              </span>
              <span className="font-mono text-zinc-500">{row.pct}%</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#151515]">
              <motion.div
                className="h-full rounded-full"
                style={{ backgroundColor: row.color }}
                initial={{ width: 0 }}
                whileInView={{ width: `${row.pct}%` }}
                viewport={{ once: true, amount: 0.5 }}
                transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
              />
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

/* --- Card 2: case lifecycle ------------------------------------------------ */

const LIFECYCLE = [
  { label: 'Open', color: '#3b82f6' },
  { label: 'Assigned', color: '#6366f1' },
  { label: 'In Progress', color: '#8b5cf6' },
  { label: 'Inspection', color: '#14b8a6' },
  { label: 'Complete', color: '#10b981' },
];

function LifecycleCard() {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setActive((i) => (i + 1) % LIFECYCLE.length), 1100);
    return () => clearInterval(timer);
  }, []);

  return (
    <Card className="lg:col-span-5">
      <CardHeading
        title="State Machine Case Lifecycle"
        body="Every case moves through the same enforced path. No skipped inspections, no silent closes."
      />

      <div className="mt-8">
        {LIFECYCLE.map((node, index) => {
          const isActive = index === active;
          return (
            <div key={node.label}>
              <div className="flex items-center gap-3">
                <span
                  className="h-2 w-2 shrink-0 rounded-full transition-all duration-300"
                  style={{
                    backgroundColor: isActive ? node.color : '#2a2a2a',
                    boxShadow: isActive ? `0 0 12px ${node.color}` : 'none',
                  }}
                />
                <span
                  className="text-[13px] transition-colors duration-300"
                  style={{ color: isActive ? '#ffffff' : '#52525b' }}
                >
                  {node.label}
                </span>
                {index === LIFECYCLE.length - 1 ? (
                  <span className="text-[13px]" style={{ color: isActive ? node.color : '#2a2a2a' }}>
                    ✓
                  </span>
                ) : null}
              </div>
              {index < LIFECYCLE.length - 1 ? <div className="ml-[3px] h-5 w-px bg-[#2a2a2a]" /> : null}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/* --- Card 3: dispatch ------------------------------------------------------ */

const TECHNICIANS = [
  { initials: 'AC', name: 'Chen, A', skill: 'Electrical', status: 'Available', online: true, best: true },
  { initials: 'MJ', name: 'Johnson, M', skill: 'Drone Repair', status: '3 jobs', online: true, best: false },
  { initials: 'EV', name: 'Vasquez, E', skill: 'Mechanical', status: 'On leave', online: false, best: false },
];

function DispatchCard() {
  return (
    <Card className="lg:col-span-5">
      <CardHeading
        title="Smart Technician Dispatch"
        body="Ranked by certification, current load, and proximity — before you open the assignment dialog."
      />

      <div className="mt-8 space-y-2">
        {TECHNICIANS.map((tech) => (
          <div
            key={tech.name}
            className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 ${
              tech.best ? 'border-blue-600/30 bg-blue-600/[0.07]' : 'border-[#1a1a1a] bg-[#0f0f0f]'
            }`}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1a1a1a] font-mono text-[11px] text-zinc-400">
              {tech.initials}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: tech.online ? '#10b981' : '#3f3f46' }}
                />
                <span className="truncate text-[13px] text-zinc-300">{tech.name}</span>
              </div>
              <span className="text-[11px] text-zinc-600">{tech.skill}</span>
            </div>
            {tech.best ? (
              <span className="shrink-0 rounded-full bg-blue-600/20 px-2 py-0.5 text-[10px] font-medium text-blue-400">
                Best match
              </span>
            ) : (
              <span className="shrink-0 text-[11px] text-zinc-600">{tech.status}</span>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}

/* --- Card 4: photo evidence ------------------------------------------------ */

function PhotoCard() {
  return (
    <Card className="lg:col-span-4">
      <h3 className="text-[19px] font-semibold tracking-tight text-white">Photo documentation</h3>
      <p className="mt-2 text-[15px] leading-relaxed text-zinc-500">
        Technicians attach photos from the field. Stored in S3, linked to the case forever.
      </p>

      <div className="mt-8 flex">
        {[0, 1, 2].map((index) => (
          <div
            key={index}
            className="flex h-16 w-16 items-center justify-center rounded-lg border border-[#222222] bg-[#1a1a1a]"
            style={{ marginLeft: index === 0 ? 0 : -14, zIndex: 3 - index }}
          >
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-5 w-5 text-zinc-700">
              <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="1.5" />
              <circle cx="8.5" cy="10" r="1.5" fill="currentColor" />
              <path d="m4 17 5-4 4 3 3-2 4 3" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
            </svg>
          </div>
        ))}
      </div>
    </Card>
  );
}

/* --- Card 5: test suite ---------------------------------------------------- */

function TestsCard() {
  return (
    <motion.div
      variants={reveal}
      className="rounded-2xl border border-blue-500/20 p-6 transition-all duration-200 hover:border-blue-400/30 sm:p-8 lg:col-span-3"
      style={{ background: 'linear-gradient(135deg, #1d4ed8, #1e3a8a)' }}
    >
      <p className="font-mono text-[28px] font-bold leading-none text-white">384 tests</p>
      <p className="mt-2 text-sm font-medium text-blue-200">All passing</p>
      <p className="mt-3 text-sm leading-relaxed text-blue-300/90">
        90%+ coverage. Built for production.
      </p>

      <div className="mt-6 rounded-lg bg-black/30 p-3 font-mono text-[13px] leading-relaxed">
        <p className="text-emerald-400">✓ 384 passing (12.3s)</p>
        <p className="text-blue-300/70">0 failing</p>
      </div>
    </motion.div>
  );
}

/* --- Card 6: audit trail --------------------------------------------------- */

const AUDIT_ROWS = [
  { time: '10:30:01 AM', action: 'case_updated', entity: 'MAINT-2026-000042' },
  { time: '10:29:55 AM', action: 'part_consumed', entity: 'DRONE-BATT-001' },
  { time: '10:29:12 AM', action: 'status→inspection', entity: 'WO-2026-001823' },
];

function AuditCard() {
  return (
    <Card className="lg:col-span-5">
      <h3 className="text-[19px] font-semibold tracking-tight text-white">Immutable Audit Trail</h3>
      <p className="mt-2 text-[15px] leading-relaxed text-zinc-500">
        Every state change written once and never edited.
      </p>

      <div className="mt-6 space-y-2">
        {AUDIT_ROWS.map((row) => (
          <div key={row.entity} className="flex items-center gap-3 border-b border-[#141414] pb-2 last:border-b-0">
            <span className="shrink-0 font-mono text-[11px] text-zinc-600">{row.time}</span>
            <span className="min-w-0 flex-1 truncate text-[13px] text-zinc-400">{row.action}</span>
            <span className="shrink-0 rounded border border-[#1f1f1f] bg-[#111111] px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
              {row.entity}
            </span>
          </div>
        ))}
      </div>

      <span className="mt-5 inline-flex rounded-full bg-emerald-500/10 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-emerald-400">
        Insert-only · DB trigger enforced
      </span>
    </Card>
  );
}

/* --- Section --------------------------------------------------------------- */

export default function BentoGrid() {
  return (
    <section id="features" className="scroll-mt-16 border-t border-[#111111] bg-black py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <motion.div
          variants={reveal}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.4 }}
          className="flex flex-col items-center text-center"
        >
          <span className="rounded-full border border-[#222222] bg-[#111111] px-3 py-1 text-xs text-zinc-400">
            FEATURES
          </span>
          <h2 className="text-gradient-hero mt-6 text-[34px] font-bold leading-[1.1] tracking-[-0.02em] sm:text-5xl">
            One platform.
            <br />
            Total fleet control.
          </h2>
          <p className="mt-5 max-w-2xl text-[17px] leading-relaxed text-zinc-500 sm:text-lg">
            Built for operations managers, maintenance supervisors, and technicians in the field.
          </p>
        </motion.div>

        <motion.div
          variants={stagger}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.1 }}
          className="mt-16 grid grid-cols-1 gap-4 lg:grid-cols-12"
        >
          <ReadinessCard />
          <LifecycleCard />
          <DispatchCard />
          <PhotoCard />
          <TestsCard />
          <AuditCard />
        </motion.div>
      </div>
    </section>
  );
}
