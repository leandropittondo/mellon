import { ContextMenu } from "@base-ui/react/context-menu";
import {
  EnvelopeSimpleIcon,
  EnvelopeSimpleOpenIcon,
  GearSixIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  PushPinIcon,
  PushPinSlashIcon,
  SidebarSimpleIcon,
  TrashIcon,
  XIcon,
} from "@phosphor-icons/react";
import { motion } from "motion/react";
import { useState } from "react";
import { botStore, ui } from "../lib/app";
import { preview, type Bot } from "../lib/bots";
import { useMascotState, type MascotState } from "../lib/mascot";
import { spring } from "../lib/motion";
import { useStore } from "../lib/store";
import { BotAvatar } from "./BotAvatar";

export const RAIL_WIDTH = 272;

export type Activity = { text?: string; at?: number };

const ITEM =
  "flex h-8 cursor-default items-center gap-2.5 rounded-[10px] px-2 outline-none select-none data-[highlighted]:bg-hover";

// What a Bot is doing, in place of its last message while it works.
const DOING: Partial<Record<MascotState, string>> = {
  sending: "Sending…",
  thinking: "Thinking…",
  searching: "Searching…",
  streaming: "Writing…",
  writing: "Writing…",
  uploading: "Uploading…",
  listening: "Listening…",
  waiting: "Waiting for you",
};

function when(t: number) {
  const d = new Date(t);
  const now = new Date();
  if (d.toDateString() === now.toDateString())
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const days = (now.getTime() - t) / 86_400_000;
  if (days < 7) return d.toLocaleDateString([], { weekday: "short" });
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

// Every Bot, one click away: avatar with its live mood, role, last message
// and time. Pinned Bots and your folders come first. Search and Unread narrow
// the list.
export function BotRail({
  bots,
  activeId,
  activity,
  onSelect,
  onClose,
}: {
  bots: Bot[];
  activeId: string;
  activity: Record<string, Activity>;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const unread = useStore(botStore, (s) => s.unread);
  const pinned = useStore(botStore, (s) => s.pinned);
  const sections = useStore(botStore, (s) => s.sections);
  const [tab, setTab] = useState<"all" | "unread">("all");
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  const shown = bots.filter(
    (b) =>
      (tab === "all" || unread.includes(b.id)) &&
      (!q ||
        b.name.toLowerCase().includes(q) ||
        (b.category ?? "").toLowerCase().includes(q)),
  );
  const inSection = new Set(sections.flatMap((s) => s.botIds));
  const groups = [
    {
      id: "pinned",
      name: "Pinned",
      list: shown.filter((b) => pinned.includes(b.id)),
    },
    ...sections.map((s) => ({
      id: s.id,
      name: s.name,
      list: shown.filter(
        (b) => s.botIds.includes(b.id) && !pinned.includes(b.id),
      ),
    })),
    {
      id: "rest",
      name: pinned.length || sections.length ? "Bots" : "",
      list: shown.filter((b) => !pinned.includes(b.id) && !inSection.has(b.id)),
    },
  ].filter((g) => g.list.length > 0);

  return (
    <motion.aside
      key="rail"
      initial={{ width: 0 }}
      animate={{ width: RAIL_WIDTH }}
      exit={{ width: 0 }}
      transition={spring.snappy}
      className="relative h-full shrink-0 overflow-hidden bg-sidebar shadow-[inset_-0.5px_0_0_var(--c-border-2)]"
      aria-label="Bots"
    >
      <div className="flex h-full flex-col" style={{ width: RAIL_WIDTH }}>
        {/* Title bar: clear of the traffic lights, and it moves the window. */}
        <div
          className="flex h-14 shrink-0 items-center justify-end gap-0.5 pr-2.5 pl-[84px]"
          data-tauri-drag-region
        >
          <RailButton
            label="New bot"
            onClick={() => ui.set({ createBotOpen: true })}
          >
            <PlusIcon size={16} />
          </RailButton>
          <RailButton label="Hide bots (⌃⌘S)" onClick={onClose}>
            <SidebarSimpleIcon size={17} />
          </RailButton>
        </div>

        <div className="px-3">
          <label className="flex h-8 items-center gap-2 rounded-[10px] bg-hover px-2.5 text-ink-tertiary focus-within:text-ink-secondary">
            <MagnifyingGlassIcon size={14} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) =>
                e.key === "Escape" &&
                query &&
                (e.stopPropagation(), setQuery(""))
              }
              placeholder="Search bots"
              aria-label="Search bots"
              className="min-w-0 flex-1 bg-transparent text-x14 text-ink outline-none placeholder:text-ink-quaternary"
            />
            {query && (
              <button
                aria-label="Clear search"
                onClick={() => setQuery("")}
                className="flex size-4 items-center justify-center rounded-full hover:text-ink"
              >
                <XIcon size={11} weight="bold" />
              </button>
            )}
          </label>
          <div className="mt-2 flex gap-1" role="tablist" aria-label="Show">
            <Tab on={tab === "all"} onClick={() => setTab("all")}>
              All
            </Tab>
            <Tab on={tab === "unread"} onClick={() => setTab("unread")}>
              Unread
              {unread.length > 0 && (
                <span className="ml-1.5 min-w-4 rounded-full bg-active px-1 text-center text-[11px] leading-4 text-ink-secondary">
                  {unread.length}
                </span>
              )}
            </Tab>
          </div>
        </div>

        <div className="mt-1 min-h-0 flex-1 overflow-y-auto px-2 pt-1 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {groups.map((g) => (
            <div key={g.id} className="mb-1">
              {g.name && (
                <div className="px-2 pt-2 pb-1 text-[12px] font-medium text-ink-tertiary">
                  {g.name}
                </div>
              )}
              {g.list.map((b) => (
                <Row
                  key={b.id}
                  bot={b}
                  primary={b.id === bots[0]?.id}
                  active={b.id === activeId}
                  unread={unread.includes(b.id)}
                  pinned={pinned.includes(b.id)}
                  activity={activity[b.id]}
                  onSelect={onSelect}
                />
              ))}
            </div>
          ))}
          {groups.length === 0 && (
            <p className="px-3 py-8 text-center text-x13 text-ink-tertiary">
              {q ? `No bots match “${query.trim()}”` : "You're all caught up"}
            </p>
          )}
        </div>
      </div>
    </motion.aside>
  );
}

function Row({
  bot,
  primary,
  active,
  unread,
  pinned,
  activity,
  onSelect,
}: {
  bot: Bot;
  primary: boolean;
  active: boolean;
  unread: boolean;
  pinned: boolean;
  activity?: Activity;
  onSelect: (id: string) => void;
}) {
  const state = useMascotState(bot.id);
  const doing = DOING[state];
  const line =
    doing ??
    (activity?.text
      ? preview(activity.text)
      : bot.description || "No messages yet");
  const markRead = (read: boolean) =>
    botStore.set((s) => ({
      unread: read
        ? s.unread.filter((x) => x !== bot.id)
        : s.unread.includes(bot.id)
          ? s.unread
          : [...s.unread, bot.id],
    }));
  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger
        render={
          <button
            onClick={() => onSelect(bot.id)}
            aria-current={active || undefined}
            className="group relative flex w-full items-center gap-2.5 rounded-[12px] px-2 py-2 text-left outline-none focus-visible:shadow-[inset_0_0_0_1.5px_var(--c-accent-ring)] data-[popup-open]:bg-hover"
          />
        }
      >
        {active && (
          <motion.span
            layoutId="rail-active"
            transition={spring.snappy}
            className="absolute inset-0 rounded-[12px] bg-active"
          />
        )}
        <span className="absolute inset-0 rounded-[12px] transition-colors duration-[var(--duration-fast)] group-hover:bg-hover" />
        <span className="relative shrink-0">
          <BotAvatar bot={bot} size={36} follow={false} />
          {unread && (
            <span className="chip-pop absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-accent shadow-[0_0_0_2px_var(--c-sidebar)]" />
          )}
        </span>
        <span className="relative flex min-w-0 flex-1 flex-col gap-px">
          <span className="flex items-center gap-1.5">
            <span
              className={`truncate text-x14 ${unread ? "font-semibold text-ink" : "text-ink"}`}
            >
              {bot.name}
            </span>
            {bot.category && (
              <span className="shrink-0 truncate rounded-[6px] bg-hover px-1.5 text-[11px] leading-[18px] text-ink-tertiary">
                {bot.category}
              </span>
            )}
            {pinned && (
              <PushPinIcon
                size={11}
                weight="fill"
                className="shrink-0 text-ink-quaternary"
              />
            )}
            {activity?.at && !doing && (
              <span className="ml-auto shrink-0 pl-1 text-[12px] text-ink-tertiary">
                {when(activity.at)}
              </span>
            )}
          </span>
          <span
            className={`truncate text-x13 ${doing ? "text-accent" : unread ? "text-ink-secondary" : "text-ink-tertiary"}`}
          >
            {line}
          </span>
        </span>
      </ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Positioner className="z-40">
          <ContextMenu.Popup className="popover flex w-[210px] flex-col gap-0.5 rounded-[14px] bg-elevated p-[5px] text-x14 shadow-[var(--shadow-popover)] outline-none">
            <ContextMenu.Item
              className={ITEM}
              onClick={() => ui.set({ manageBotId: bot.id })}
            >
              <GearSixIcon size={15} className="text-ink-secondary" />
              Customize
            </ContextMenu.Item>
            <ContextMenu.Item
              className={ITEM}
              onClick={() =>
                botStore.set((s) => ({
                  pinned: pinned
                    ? s.pinned.filter((x) => x !== bot.id)
                    : [...s.pinned, bot.id],
                }))
              }
            >
              {pinned ? (
                <PushPinSlashIcon size={15} className="text-ink-secondary" />
              ) : (
                <PushPinIcon size={15} className="text-ink-secondary" />
              )}
              {pinned ? "Unpin" : "Pin to top"}
            </ContextMenu.Item>
            <ContextMenu.Item className={ITEM} onClick={() => markRead(unread)}>
              {unread ? (
                <EnvelopeSimpleOpenIcon
                  size={15}
                  className="text-ink-secondary"
                />
              ) : (
                <EnvelopeSimpleIcon size={15} className="text-ink-secondary" />
              )}
              {unread ? "Mark as read" : "Mark as unread"}
            </ContextMenu.Item>
            {!primary && (
              <>
                <div className="mx-2 my-1 h-px bg-active" />
                <ContextMenu.Item
                  className={`${ITEM} text-danger`}
                  onClick={() => ui.set({ deleteBotId: bot.id })}
                >
                  <TrashIcon size={15} />
                  Delete
                </ContextMenu.Item>
              </>
            )}
          </ContextMenu.Popup>
        </ContextMenu.Positioner>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}

function Tab({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      role="tab"
      aria-selected={on}
      onClick={onClick}
      className={`flex h-7 items-center rounded-full px-3 text-x13 transition-colors duration-[var(--duration-fast)] outline-none ${on ? "bg-active text-ink" : "text-ink-tertiary hover:bg-hover hover:text-ink-secondary"}`}
    >
      {children}
    </button>
  );
}

export function RailButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex size-8 items-center justify-center rounded-full text-ink-tertiary transition-colors duration-[var(--duration-fast)] hover:bg-hover hover:text-ink"
    >
      {children}
    </button>
  );
}
