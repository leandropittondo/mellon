import { ContextMenu } from "@base-ui/react/context-menu";
import { GearSixIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";
import { setMascot } from "../lib/mascot";
import { botStore, ui } from "../lib/app";
import { type Bot, isChief } from "../lib/bots";
import { spring } from "../lib/motion";
import { useStore } from "../lib/store";
import { BotAvatar } from "./BotAvatar";

// The composer rests at HOME_BOTTOM from the window's bottom edge on the home
// screen; the greeting sits above it and the crew below.
export const HOME_BOTTOM = "44%";

const enter = (delay: number) => ({
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -6, transition: { duration: 0.15 } },
  transition: { delay, duration: 0.35, ease: [0.23, 1, 0.32, 1] as const },
});

export function Home({
  bot,
  bots,
  crew = true,
  onSelect,
}: {
  bot: Bot;
  bots: Bot[];
  /** The crew row hides while the list of Bots is open beside it. */
  crew?: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <motion.div
      key="home"
      exit={{ opacity: 0, transition: { duration: 0.15 } }}
      className="pointer-events-none absolute inset-0"
    >
      <div
        className="absolute inset-x-0 flex flex-col items-center gap-4"
        style={{ bottom: `calc(${HOME_BOTTOM} + 84px)` }}
      >
        <motion.div
          key={`face-${bot.id}`}
          initial={{ opacity: 0, scale: 0.6, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 18 }}
        >
          <BotAvatar bot={bot} size={80} follow="always" />
        </motion.div>
        <motion.p
          {...enter(0.05)}
          key={`hi-${bot.id}`}
          className="m-0 text-x22 font-semibold tracking-tight text-ink"
        >
          What should we work on?
        </motion.p>
        <motion.button
          {...enter(0.08)}
          key={`custom-${bot.id}`}
          onClick={() => ui.set({ manageBotId: bot.id })}
          className="pointer-events-auto -mt-2 flex h-7 items-center gap-1.5 rounded-full px-3 text-x13 text-ink-tertiary transition-colors duration-[var(--duration-fast)] hover:bg-hover hover:text-ink"
        >
          <GearSixIcon size={13} />
          {bot.description ? bot.description : isChief(bot.id) ? "Your Chief of Staff" : `Customize ${bot.name}`}
        </motion.button>
      </div>
      {crew && (
    <motion.div
          {...enter(0.12)}
          className="pointer-events-auto absolute inset-x-0 flex justify-center px-6"
          style={{ top: `calc(100% - ${HOME_BOTTOM} + 20px)` }}
        >
          <Crew bots={bots} activeId={bot.id} onSelect={onSelect} />
        </motion.div>
      )}
    </motion.div>
  );
}

const ITEM =
  "flex h-8 cursor-default items-center gap-2.5 rounded-[10px] px-2 outline-none select-none data-[highlighted]:bg-hover";

// Right-click a Bot to customize or delete it.
// Your Bots under the composer: pick who you are talking to before you type.
function Crew({
  bots,
  activeId,
  onSelect,
}: {
  bots: Bot[];
  activeId: string;
  onSelect: (id: string) => void;
}) {
  const unread = useStore(botStore, (s) => s.unread);
  // Drag a Bot down to the bin to delete it. It looks surprised while carried
  // and sad over the bin; dropping there asks before deleting.
  const [dragging, setDragging] = useState<string | null>(null);
  const [overBin, setOverBin] = useState(false);
  const bin = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  // Read on drop: a fast drag can end before the state above re-renders.
  const overRef = useRef(false);
  const isOver = (x: number, y: number) => {
    const r = bin.current?.getBoundingClientRect();
    return !!r && x > r.left - 16 && x < r.right + 16 && y > r.top - 16 && y < r.bottom + 16;
  };
  return (
    <div data-crew className="relative flex flex-col items-center">
    <div className="flex flex-wrap items-start justify-center gap-1">
      {bots.map((b) => {
        const active = b.id === activeId;
        return (
          <ContextMenu.Root key={b.id}>
          <ContextMenu.Trigger render={<span className="flex" />}>
          <motion.button
            onClick={() => {
              if (moved.current) return;
              onSelect(b.id);
            }}
            drag={b.id !== bots[0].id}
            dragSnapToOrigin
            dragElastic={0.6}
            dragTransition={{ bounceStiffness: 420, bounceDamping: 26 }}
            whileDrag={{ scale: overBin ? 0.8 : 1.14, rotate: overBin ? 8 : -5, zIndex: 30 }}
            onDragStart={() => {
              moved.current = true;
              setDragging(b.id);
              setMascot(b.id, "scared");
            }}
            onDrag={(_, info) => {
              const over = isOver(info.point.x - window.scrollX, info.point.y - window.scrollY);
              if (over !== overRef.current) {
                overRef.current = over;
                setOverBin(over);
                setMascot(b.id, over ? "failed" : "scared");
              }
            }}
            onDragEnd={(_, info) => {
              const over = overRef.current || isOver(info.point.x - window.scrollX, info.point.y - window.scrollY);
              if (over) ui.set({ deleteBotId: b.id });
              overRef.current = false;
              setMascot(b.id, "idle");
              setDragging(null);
              setOverBin(false);
              // The click that ends a drag must not select the Bot.
              setTimeout(() => (moved.current = false), 0);
            }}
            whileTap={{ scale: 0.94 }}
            transition={spring.snappy}
            aria-pressed={active}
            className="group relative flex w-[68px] flex-col items-center gap-1 rounded-[14px] px-1 pt-2 pb-1.5 outline-none"
          >
            {active && (
              <motion.span
                layoutId="crew-active"
                transition={spring.snappy}
                className="absolute inset-0 rounded-[14px] bg-accent-soft shadow-[inset_0_0_0_1.5px_var(--c-accent-ring)]"
              />
            )}
            <span className="absolute inset-0 rounded-[14px] transition-colors duration-[var(--duration-fast)] group-hover:bg-hover" />
            <span className="relative">
              <BotAvatar bot={b} size={34} />
              {unread.includes(b.id) && (
                <span className="chip-pop absolute -top-0.5 -right-1 size-2.5 rounded-full bg-accent shadow-[0_0_0_2px_var(--c-pane)]" />
              )}
            </span>
            <span
              className={`relative max-w-full truncate text-x13 ${active ? "text-ink" : "text-ink-tertiary group-hover:text-ink-secondary"}`}
            >
              {b.name}
            </span>
          </motion.button>
          </ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner className="z-40">
              <ContextMenu.Popup className="popover flex w-[200px] flex-col gap-0.5 rounded-[14px] bg-elevated p-[5px] text-x14 shadow-[var(--shadow-popover)] outline-none">
                <ContextMenu.Item className={ITEM} onClick={() => ui.set({ manageBotId: b.id })}>
                  <GearSixIcon size={15} className="text-ink-secondary" />
                  Customize
                </ContextMenu.Item>
                {b.id !== bots[0].id && (
                  <ContextMenu.Item className={`${ITEM} text-danger`} onClick={() => ui.set({ deleteBotId: b.id })}>
                    <TrashIcon size={15} />
                    Delete
                  </ContextMenu.Item>
                )}
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
          </ContextMenu.Root>
        );
      })}
      <motion.button
        onClick={() => ui.set({ createBotOpen: true })}
        whileTap={{ scale: 0.94 }}
        transition={spring.snappy}
        className="group relative flex w-[68px] flex-col items-center gap-1 rounded-[14px] px-1 pt-2 pb-1.5 text-ink-tertiary outline-none hover:text-ink-secondary"
      >
        <span className="absolute inset-0 rounded-[14px] transition-colors duration-[var(--duration-fast)] group-hover:bg-hover" />
        <span className="relative flex size-[34px] items-center justify-center rounded-full border border-dashed border-border-1">
          <PlusIcon size={14} />
        </span>
        <span className="relative text-x13">New</span>
      </motion.button>
    </div>
      <AnimatePresence>
        {dragging && (
          <motion.div
            ref={bin}
            key="bin"
            initial={{ opacity: 0, y: -8, scale: 0.6 }}
            animate={{ opacity: 1, y: 0, scale: overBin ? 1.18 : 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.6, transition: { duration: 0.15 } }}
            transition={spring.snappy}
            className={`mt-5 flex size-12 items-center justify-center rounded-full transition-colors duration-150 ${overBin ? "bg-danger text-white" : "bg-secondary text-ink-tertiary"}`}
          >
            <Bin open={overBin} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// A bin whose lid tips open when a Bot hovers over it.
function Bin({ open }: { open: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <motion.g
        animate={{ rotate: open ? -28 : 0, y: open ? -1.5 : 0 }}
        transition={{ type: "spring", stiffness: 500, damping: 18 }}
        style={{ originX: "4px", originY: "6px" }}
      >
        <path d="M4 6h16" />
        <path d="M9.5 6V4.5h5V6" />
      </motion.g>
      <path d="M6 8.5l1 11a1.5 1.5 0 0 0 1.5 1.4h7a1.5 1.5 0 0 0 1.5-1.4l1-11" />
      <path d="M10 11.5v6M14 11.5v6" />
    </svg>
  );
}
