import { motion } from 'framer-motion';
import PublicLayout from './PublicLayout';
import { fadeUp, stagger, viewportOnce } from './animations';

export interface LegalSection {
  heading: string;
  /** Rendered as separate paragraphs; pass an array for multi-paragraph sections. */
  body: string | string[];
}

interface LegalPageProps {
  title: string;
  metaDescription: string;
  lastUpdated: string;
  sections: LegalSection[];
}

/** Shared shell for the /privacy and /terms pages. */
export default function LegalPage({ title, metaDescription, lastUpdated, sections }: LegalPageProps) {
  return (
    <PublicLayout title={`${title} · Fleet Readiness`} description={metaDescription}>
      <section className="bg-slate-900 py-16 sm:py-20">
        <motion.div
          variants={fadeUp}
          initial="hidden"
          animate="visible"
          className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8"
        >
          <h1 className="text-[40px] font-bold leading-[1.08] tracking-tight text-white sm:text-5xl">{title}</h1>
          <p className="mt-4 text-base text-gray-400">Last updated: {lastUpdated}</p>
        </motion.div>
      </section>

      <section className="bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <motion.div
            variants={stagger}
            initial="hidden"
            whileInView="visible"
            viewport={viewportOnce}
            className="space-y-10"
          >
            {sections.map((section, index) => (
              <motion.div key={section.heading} variants={fadeUp}>
                <h2 className="text-2xl font-semibold text-gray-900">
                  {index + 1}. {section.heading}
                </h2>
                {(Array.isArray(section.body) ? section.body : [section.body]).map((paragraph, paragraphIndex) => (
                  <p key={paragraphIndex} className="mt-3 text-lg leading-relaxed text-gray-600">
                    {paragraph}
                  </p>
                ))}
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>
    </PublicLayout>
  );
}
