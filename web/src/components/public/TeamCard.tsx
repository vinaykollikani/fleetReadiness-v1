import { motion } from 'framer-motion';
import { cardHover, fadeUp } from './animations';

interface TeamCardProps {
  name: string;
  role: string;
  bio: string;
  initials: string;
}

export default function TeamCard({ name, role, bio, initials }: TeamCardProps) {
  return (
    <motion.div
      variants={fadeUp}
      whileHover={cardHover}
      className="h-full rounded-xl border border-gray-200 bg-white p-8"
    >
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-gray-100 text-lg font-semibold text-gray-600">
        {initials}
      </span>
      <h3 className="mt-5 text-lg font-bold text-gray-900">{name}</h3>
      <p className="text-sm font-medium text-brand-primary">{role}</p>
      <p className="mt-3 text-base leading-relaxed text-gray-600">{bio}</p>
      <a
        href="#"
        aria-label={`${name} on LinkedIn`}
        className="mt-5 inline-flex text-gray-400 transition-colors hover:text-brand-primary"
      >
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-5 w-5">
          <path d="M6.9 21.5H3.1V9.2h3.8v12.3ZM5 7.5A2.2 2.2 0 1 1 5 3a2.2 2.2 0 0 1 0 4.5Zm16.5 14h-3.8v-6c0-1.4 0-3.3-2-3.3s-2.3 1.6-2.3 3.2v6.1H9.6V9.2h3.6v1.7h.1a4 4 0 0 1 3.6-2c3.8 0 4.5 2.5 4.5 5.8v6.8Z" />
        </svg>
      </a>
    </motion.div>
  );
}
