import type { Variants } from 'framer-motion';

/**
 * Shared motion variants for the public marketing site. Kept in one place so every
 * section fades in with the same timing — the pages read as one document, not a
 * stack of independently-animated widgets.
 */
export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 30 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.5 } },
};

export const stagger: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.1 } },
};

/** Faster stagger for the hero, which animates on mount rather than on scroll. */
export const heroStagger: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.12, delayChildren: 0.1 } },
};

export const cardHover = { y: -4, boxShadow: '0 20px 40px rgba(0,0,0,0.1)' };

export const viewportOnce = { once: true, amount: 0.2 } as const;
