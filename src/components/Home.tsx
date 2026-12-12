import { ContextMenu } from "@base-ui/react/context-menu";
import { GearSixIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { motion } from "motion/react";
import { botStore, ui } from "../lib/app";
import type { Bot } from "../lib/bots";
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
  onSelect,
}: {
  bot: Bot;
  bots: Bot[];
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
          {bot.description ? bot.description : `Customize ${bot.name}`}
        </motion.button>
      </div>
      <motion.div
        {...enter(0.12)}
        className="pointer-events-auto absolute inset-x-0 flex justify-center px-6"
        style={{ top: `calc(100% - ${HOME_BOTTOM} + 20px)` }}
      >
        <Crew bots={bots} activeId={bot.id} onSelect={onSelect} />
      </motion.div>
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
  return (
    <div className="flex flex-wrap items-start justify-center gap-1">
      {bots.map((b) => {
        const active = b.id === activeId;
        return (
          <ContextMenu.Root key={b.id}>
          <ContextMenu.Trigger render={<span className="flex" />}>
          <motion.button
            onClick={() => onSelect(b.id)}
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
  );
}
