import { useEffect, useRef, useState } from 'react';
import { useInView } from 'framer-motion';

interface Stat {
  target: number;
  decimals: number;
  prefix: string;
  suffix: string;
  label: string;
}

const STATS: Stat[] = [
  { target: 10000, decimals: 0, prefix: '', suffix: '+', label: 'Assets under management' },
  { target: 34, decimals: 0, prefix: '', suffix: '%', label: 'Average MTTR reduction' },
  { target: 99.9, decimals: 1, prefix: '', suffix: '%', label: 'Platform uptime SLA' },
  { target: 200, decimals: 0, prefix: '< ', suffix: 'ms', label: 'API response time (p95)' },
];

const DURATION_MS = 1100;
const TICK_MS = 30;

function format(value: number, stat: Stat): string {
  const [whole, fraction] = value.toFixed(stat.decimals).split('.');
  const grouped = Number(whole).toLocaleString('en-US');
  return `${stat.prefix}${fraction ? `${grouped}.${fraction}` : grouped}${stat.suffix}`;
}

function Counter({ stat, active }: { stat: Stat; active: boolean }) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!active) return undefined;

    const steps = Math.ceil(DURATION_MS / TICK_MS);
    let step = 0;
    const timer = setInterval(() => {
      step += 1;
      // Cubic ease-out so the figure decelerates into place rather than stopping dead.
      const progress = 1 - (1 - step / steps) ** 3;
      setValue(step >= steps ? stat.target : stat.target * progress);
      if (step >= steps) clearInterval(timer);
    }, TICK_MS);

    return () => clearInterval(timer);
  }, [active, stat.target]);

  return <span>{format(value, stat)}</span>;
}

export default function Stats() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.3 });

  return (
    <section className="border-y border-[#111111] bg-black py-20 sm:py-24">
      <div ref={ref} className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="grid grid-cols-2 gap-y-12 lg:grid-cols-4 lg:gap-y-0">
          {STATS.map((stat, index) => (
            <div
              key={stat.label}
              className={`px-2 text-center lg:px-6 ${
                index > 0 ? 'lg:border-l lg:border-[#1f1f1f]' : ''
              } ${index % 2 === 1 ? 'border-l border-[#1f1f1f] lg:border-l' : ''}`}
            >
              <p className="font-mono text-[36px] font-bold leading-none tracking-tight text-white sm:text-5xl lg:text-[64px]">
                <Counter stat={stat} active={inView} />
              </p>
              <p className="mt-4 text-xs uppercase tracking-wider text-zinc-500 sm:text-sm">{stat.label}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
