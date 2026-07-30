import { motion } from 'framer-motion';
import { StarIcon } from '@heroicons/react/24/solid';
import { cardHover, fadeUp } from './animations';

interface TestimonialCardProps {
  quote: string;
  name: string;
  title: string;
  company: string;
  initials: string;
}

export default function TestimonialCard({ quote, name, title, company, initials }: TestimonialCardProps) {
  return (
    <motion.figure
      variants={fadeUp}
      whileHover={cardHover}
      className="flex h-full flex-col rounded-xl border border-gray-200 bg-white p-8"
    >
      <span className="font-serif text-5xl leading-none text-brand-primary" aria-hidden="true">
        &ldquo;
      </span>
      <blockquote className="mt-4 flex-1 text-lg leading-relaxed text-gray-600">{quote}</blockquote>

      <figcaption className="mt-8 flex items-center gap-4 border-t border-gray-200 pt-6">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gray-100 text-sm font-semibold text-gray-600">
          {initials}
        </span>
        <div className="min-w-0">
          <p className="font-semibold text-gray-900">{name}</p>
          <p className="text-sm text-gray-500">
            {title} · {company}
          </p>
          <div className="mt-1.5 flex gap-0.5" aria-label="Rated 5 out of 5">
            {Array.from({ length: 5 }).map((_, index) => (
              // eslint-disable-next-line react/no-array-index-key
              <StarIcon key={index} className="h-4 w-4 text-amber-400" aria-hidden="true" />
            ))}
          </div>
        </div>
      </figcaption>
    </motion.figure>
  );
}
