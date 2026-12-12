import { motion } from "motion/react";
import type { Bot } from "../lib/bots";
import { spring } from "../lib/motion";
import { BotAvatar } from "./BotAvatar";

// Geometry: identity pill 40px tall at y=10 (avatar inset 8px, label
// 40px from the left edge, 15px trailing room for the hover chevron); Share is
// 36px tall, 12px from the top and right edges. Hover darkens both with a
// 0.12s tint layer instead of swapping the background.
export function Header({
  bot,
  onToggleDetails,
  children,
}: {
  bot: Bot;
  onToggleDetails: () => void;
  children?: React.ReactNode;
}) {
  return (
    <header
      className="pointer-events-none absolute inset-x-0 top-0 z-10 flex h-14 items-start justify-center pt-2.5 [container-type:inline-size]"
      data-tauri-drag-region
    >
      <motion.button
        layout
        transition={spring.pill}
        whileTap={{ scale: 0.97 }}
        onClick={onToggleDetails}
        aria-label="View conversation details"
        data-chat-identity-pill
        className="island group pointer-events-auto relative flex h-10 items-center gap-2 rounded-full bg-elevated pr-3.5 pl-2 text-x15 shadow-[var(--shadow-inline)]"
      >
        <BotAvatar bot={bot} size={24} />
        <motion.span
          key={bot.id}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
        >
          {bot.name}
        </motion.span>
        <ChevronGlyph />
      </motion.button>
      <button className="island pointer-events-auto absolute top-3 right-3 h-9 rounded-full bg-elevated px-[17px] text-x15 shadow-[var(--shadow-inline)]">
        Share
      </button>
      {children}
    </header>
  );
}

// The chevron sits in a slot whose max-width grows 0 -> 12px on
// hover (a -8px margin cancels the flex gap while hidden), so the centered
// pill widens evenly on both sides; the glyph slides in from -6px.
function ChevronGlyph() {
  return (
    <span className="island-chevron-slot flex">
      <svg
        width="12"
        height="12"
        viewBox="0 0 12 12"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
        className="island-chevron shrink-0 text-ink-tertiary"
      >
        <path d="M4.5 2.75 7.75 6 4.5 9.25" />
      </svg>
    </span>
  );
}
