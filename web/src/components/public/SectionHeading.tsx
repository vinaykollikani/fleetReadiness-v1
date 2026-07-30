import { motion } from 'framer-motion';
import { fadeUp, viewportOnce } from './animations';

interface SectionHeadingProps {
  label?: string;
  title: string;
  subtitle?: string;
  align?: 'center' | 'left';
  variant?: 'light' | 'dark';
}

export default function SectionHeading({
  label,
  title,
  subtitle,
  align = 'center',
  variant = 'light',
}: SectionHeadingProps) {
  const alignment = align === 'center' ? 'text-center mx-auto' : 'text-left';
  const titleColor = variant === 'dark' ? 'text-white' : 'text-gray-900';
  const subtitleColor = variant === 'dark' ? 'text-gray-400' : 'text-gray-600';

  return (
    <motion.div
      variants={fadeUp}
      initial="hidden"
      whileInView="visible"
      viewport={viewportOnce}
      className={`max-w-3xl ${alignment}`}
    >
      {label ? (
        <p className="mb-4 text-sm font-semibold uppercase tracking-[0.18em] text-brand-primary">
          {label}
        </p>
      ) : null}
      <h2 className={`text-3xl font-bold leading-tight tracking-tight sm:text-[40px] ${titleColor}`}>
        {title}
      </h2>
      {subtitle ? <p className={`mt-5 text-lg ${subtitleColor}`}>{subtitle}</p> : null}
    </motion.div>
  );
}
