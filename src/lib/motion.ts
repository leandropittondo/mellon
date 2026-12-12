import type { Transition } from "motion/react";

// Mirrors the CSS easing tokens in index.css for Motion-driven animations.
export const ease = {
  sharp: [0.165, 0.84, 0.44, 1],
  panel: [0.23, 1, 0.32, 1],
  drawer: [0.32, 0.72, 0, 1],
  heavy: [0.645, 0.045, 0.355, 1],
} as const;

export const spring = {
  snappy: { type: "spring", stiffness: 500, damping: 35 },
  pill: { type: "spring", stiffness: 360, damping: 24 },
  soft: { type: "spring", stiffness: 175, damping: 26 },
} satisfies Record<string, Transition>;

export const messageEnter = {
  initial: { opacity: 0, y: 8, filter: "blur(2px)" },
  animate: { opacity: 1, y: 0, filter: "blur(0px)" },
  transition: { duration: 0.3, ease: ease.sharp },
};
