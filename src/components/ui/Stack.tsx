import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";

const EASE = [0.2, 0, 0, 1] as const;

// Push/pop pages: a deeper page slides in from the trailing edge over the
// current one, which drifts back 30% and dims; popping reverses it.
const variants = {
  enter: (dir: number) => (dir > 0 ? { x: "100%", opacity: 1, zIndex: 1 } : { x: "-30%", opacity: 0.4, zIndex: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir: number) => (dir > 0 ? { x: "-30%", opacity: 0.4, zIndex: 0 } : { x: "100%", opacity: 1, zIndex: 1 }),
};

export function Stack({ depth, pageKey, children }: { depth: number; pageKey: string; children: ReactNode }) {
  const prev = useRef(depth);
  const dirRef = useRef(1);
  const dir = depth > prev.current ? 1 : depth < prev.current ? -1 : dirRef.current;
  useEffect(() => {
    prev.current = depth;
    dirRef.current = dir;
  });
  return (
    <div className="relative min-h-0 flex-1 overflow-hidden">
      <AnimatePresence initial={false} custom={dir}>
        <motion.div
          key={pageKey}
          custom={dir}
          variants={variants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ duration: 0.3, ease: EASE }}
          className="absolute inset-0 flex flex-col bg-elevated"
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
