import type { ComponentType, SVGProps } from 'react';
import { motion } from 'framer-motion';
import { cardHover, fadeUp } from './animations';

interface FeatureCardProps {
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  title: string;
  body: string;
}

export default function FeatureCard({ icon: Icon, title, body }: FeatureCardProps) {
  return (
    <motion.div
      variants={fadeUp}
      whileHover={cardHover}
      className="group h-full rounded-xl border border-gray-200 border-l-4 border-l-transparent bg-white p-8 transition-colors hover:border-l-brand-primary"
    >
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-100">
        <Icon className="h-8 w-8 text-brand-primary" aria-hidden="true" />
      </span>
      <h3 className="mt-6 text-xl font-semibold text-gray-900">{title}</h3>
      <p className="mt-3 text-base leading-relaxed text-gray-600">{body}</p>
    </motion.div>
  );
}
