import { ContextMenu } from "@base-ui/react/context-menu";
import {
  CaretRightIcon,
  EnvelopeSimpleIcon,
  FolderIcon,
  FolderPlusIcon,
  FolderMinusIcon,
  PencilSimpleIcon,
  EnvelopeSimpleOpenIcon,
  GearSixIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  PushPinIcon,
  PushPinSlashIcon,
  SidebarSimpleIcon,
  StarIcon,
  TrashIcon,
  XIcon,
} from "@phosphor-icons/react";
import { motion } from "motion/react";
import { useMemo, useState } from "react";
import {
  addFolder,
  botStore,
  deleteFolder,
  moveToFolder,
  ui,
  updateFolder,
  type Folder,
} from "../lib/app";
import { isChief, preview, type Bot } from "../lib/bots";
import { chats, searchChats } from "../lib/chats";
import { useCollection } from "../lib/db";
import { useMascotState, type MascotState } from "../lib/mascot";
import { spring } from "../lib/motion";
import { useStore } from "../lib/store";
import { goTo } from "../lib/view";
import { BotAvatar } from "./BotAvatar";

export const RAIL_WIDTH = 272;

export type Activity = { text?: string; status?: string; at?: number };

type Group = { id: string; name: string; list: Bot[]; folder?: Folder };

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

// Mellon, the Chief of Staff, on top. Then every Bot, one click away: avatar with its live mood, role, last message
// and time. Pinned Bots and your groups come first. Search and Unread narrow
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
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);

  const q = query.trim().toLowerCase();
  const matches = bots.filter(
    (b) =>
      (tab === "all" || unread.includes(b.id)) &&
      (!q ||
        b.name.toLowerCase().includes(q) ||
        (b.category ?? "").toLowerCase().includes(q)),
  );
  const chief = matches.find((b) => isChief(b.id));
  const shown = matches.filter((b) => !isChief(b.id));
  const all = useCollection(chats);
  const found = useMemo(() => (q.length > 1 ? searchChats(q, { limit: 30 }) : []), [q, all]);
  const inSection = new Set(sections.flatMap((s) => s.botIds));
  // While searching or showing unread only, empty groups step aside.
  const filtering = !!q || tab === "unread";
  const groups = (
    [
    { id: "pinned", name: "Pinned", list: shown.filter((b) => pinned.includes(b.id)) },
    ...sections.map((f) => ({
      id: f.id,
      name: f.name,
      folder: f,
      list: shown.filter((b) => f.botIds.includes(b.id) && !pinned.includes(b.id)),
    })),
    {
      id: "rest",
      name: shown.some((b) => pinned.includes(b.id)) || sections.length ? "Bots" : "",
      list: shown.filter((b) => !pinned.includes(b.id) && !inSection.has(b.id)),
    },
    ] as Group[]
  ).filter((g) => g.list.length > 0 || (g.folder && !filtering) || (g.id === "rest" && dragging));

  const [renaming, setRenaming] = useState<string | null>(null);
  const newFolder = (botId?: string) => setRenaming(addFolder(botId));
  // Dropping a Bot on a group: a group takes it in, Pinned pins it, Bots
  // takes it out of its group.
  const drop = (g: Group, botId: string) => {
    if (g.id === "pinned") {
      if (!pinned.includes(botId)) botStore.set((s) => ({ pinned: [...s.pinned, botId] }));
      return;
    }
    if (pinned.includes(botId)) botStore.set((s) => ({ pinned: s.pinned.filter((x) => x !== botId) }));
    moveToFolder(botId, g.folder ? g.folder.id : null);
  };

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
          <RailButton label="New group" onClick={() => newFolder()}>
            <FolderPlusIcon size={16} />
          </RailButton>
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
          <label className="flex h-8 items-center gap-2 rounded-[10px] bg-hover px-2.5 text-ink-tertiary transition-shadow duration-[var(--duration-fast)] focus-within:text-ink-secondary focus-within:shadow-[0_0_0_1.5px_var(--c-accent-ring)]">
            <MagnifyingGlassIcon size={14} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) =>
                e.key === "Escape" &&
                query &&
                (e.stopPropagation(), setQuery(""))
              }
              placeholder="Search bots and chats"
              aria-label="Search bots and chats"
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
          {chief && (
            <ChiefTile
              bot={chief}
              active={chief.id === activeId}
              unread={unread.includes(chief.id)}
              status={activity[chief.id]?.status}
              onSelect={onSelect}
            />
          )}
          {groups.map((g) => {
            const collapsed = !!g.folder?.collapsed && !filtering;
            return (
              <div
                key={g.id}
                onDragOver={(e) => {
                  if (!dragging) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (over !== g.id) setOver(g.id);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver((o) => (o === g.id ? null : o));
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = e.dataTransfer.getData("text/mellon-bot") || dragging;
                  if (id) drop(g, id);
                  setOver(null);
                  setDragging(null);
                }}
                className={`mb-1 flex flex-col gap-0.5 rounded-[14px] transition-colors duration-[var(--duration-fast)] ${over === g.id ? "bg-accent-soft shadow-[inset_0_0_0_1.5px_var(--c-accent-ring)]" : ""}`}
              >
                {g.folder ? (
                  <FolderHeader
                    folder={g.folder}
                    count={g.list.length}
                    unread={g.list.some((b) => unread.includes(b.id))}
                    collapsed={collapsed}
                    renaming={renaming === g.folder.id}
                    onRenameStart={() => setRenaming(g.folder!.id)}
                    onRenameEnd={() => setRenaming(null)}
                  />
                ) : (
                  g.name && <div className="mt-1 flex h-7 items-center px-2 text-[12px] font-medium text-ink-tertiary">{g.name}</div>
                )}
                {!collapsed &&
                  g.list.map((b) => (
                    <Row
                      key={b.id}
                      bot={b}
                      active={b.id === activeId}
                      unread={unread.includes(b.id)}
                      pinned={pinned.includes(b.id)}
                      activity={activity[b.id]}
                      folders={sections}
                      onSelect={onSelect}
                      onNewFolder={() => newFolder(b.id)}
                      onDragStart={() => setDragging(b.id)}
                      onDragEnd={() => {
                        setDragging(null);
                        setOver(null);
                      }}
                    />
                  ))}
                {!collapsed && g.folder && g.list.length === 0 && (
                  <p className="m-0 pt-0.5 pr-2 pb-2 pl-[26px] text-x13 text-ink-quaternary">
                    Drag bots here or{" "}
                    <button onClick={() => ui.set({ createBotOpen: true, createBotIn: g.folder!.id })} className="text-ink-secondary underline hover:text-ink">
                      make one
                    </button>
                  </p>
                )}
              </div>
            );
          })}
          {found.length > 0 && (
            <div className="flex flex-col gap-0.5">
              <div className="mt-1 flex h-7 items-center px-2 text-[12px] font-medium text-ink-tertiary">Chats</div>
              {found.map((f) => (
                <button
                  key={f.chat.id}
                  onClick={() => goTo(f.chat.id, f.message?.id)}
                  className="flex w-full flex-col gap-px rounded-[12px] px-2 py-1.5 text-left outline-none transition-colors duration-[var(--duration-fast)] hover:bg-hover focus-visible:shadow-[inset_0_0_0_1.5px_var(--c-accent-ring)]"
                >
                  <span className="flex items-center gap-1.5">
                    <span className="min-w-0 truncate text-x14 text-ink">{f.chat.title}</span>
                    <span className="ml-auto shrink-0 pl-1 text-[12px] text-ink-tertiary">{when(f.at)}</span>
                  </span>
                  <span className="line-clamp-2 text-x13 text-ink-tertiary">
                    {bots.find((b) => b.id === f.chat.botId)?.name}: {f.snippet || "File"}
                  </span>
                </button>
              ))}
            </div>
          )}
          {!chief && groups.length === 0 && found.length === 0 && (
            <p className="px-3 py-8 text-center text-x13 text-ink-tertiary">
              {q ? `Nothing matches “${query.trim()}”` : "You're all caught up"}
            </p>
          )}
        </div>
      </div>
    </motion.aside>
  );
}

// Mellon stands apart: centered above the list, with a star, and it can't be
// moved, pinned or deleted.
function ChiefTile({ bot, active, unread, status, onSelect }: { bot: Bot; active: boolean; unread: boolean; status?: string; onSelect: (id: string) => void }) {
  const doing = DOING[useMascotState(bot.id)];
  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger
        render={
          <button
            onClick={() => onSelect(bot.id)}
            aria-current={active || undefined}
            className={`mx-auto mt-1 mb-2 flex w-[148px] flex-col items-center rounded-[16px] px-2 pt-3 pb-2 outline-none transition-colors duration-[var(--duration-fast)] focus-visible:shadow-[inset_0_0_0_1.5px_var(--c-accent-ring)] ${active ? "bg-active" : "hover:bg-hover data-[popup-open]:bg-hover"}`}
          />
        }
      >
        <span className="relative">
          <BotAvatar bot={bot} size={56} follow={false} />
          <span className="absolute -right-1 -bottom-0.5 flex size-5 items-center justify-center rounded-full bg-[#f29a0e] text-white shadow-[0_0_0_2px_var(--c-sidebar)]">
            <StarIcon size={11} weight="fill" />
          </span>
          {unread && <span className="chip-pop absolute top-0 -right-0.5 size-2.5 rounded-full bg-accent shadow-[0_0_0_2px_var(--c-sidebar)]" />}
        </span>
        <span className="mt-2 max-w-full truncate text-x14 font-medium text-ink">{bot.name}</span>
        <span className={`max-w-full truncate text-[12px] leading-4 ${doing ? "text-accent" : "text-ink-tertiary"}`}>
          {doing ? (status ?? doing) : "Chief of Staff"}
        </span>
      </ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Positioner className="z-40">
          <ContextMenu.Popup className="popover flex w-[190px] flex-col gap-0.5 rounded-[14px] bg-elevated p-[5px] text-x14 shadow-[var(--shadow-popover)] outline-none">
            <ContextMenu.Item className={ITEM} onClick={() => ui.set({ manageBotId: bot.id })}>
              <GearSixIcon size={15} className="text-ink-secondary" />
              Customize
            </ContextMenu.Item>
          </ContextMenu.Popup>
        </ContextMenu.Positioner>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}

function Row({
  bot,
  active,
  unread,
  pinned,
  activity,
  folders,
  onSelect,
  onNewFolder,
  onDragStart,
  onDragEnd,
}: {
  bot: Bot;
  active: boolean;
  unread: boolean;
  pinned: boolean;
  activity?: Activity;
  folders: Folder[];
  onSelect: (id: string) => void;
  onNewFolder: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  const home = folders.find((f) => f.botIds.includes(bot.id));
  const state = useMascotState(bot.id);
  const doing = DOING[state];
  const line =
    (doing && activity?.status) ??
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
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData("text/mellon-bot", bot.id);
              e.dataTransfer.effectAllowed = "move";
              onDragStart();
            }}
            onDragEnd={onDragEnd}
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
        {!active && (
          <span className="absolute inset-0 rounded-[12px] transition-colors duration-[var(--duration-fast)] group-hover:bg-hover" />
        )}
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
            <ContextMenu.SubmenuRoot>
              <ContextMenu.SubmenuTrigger className={ITEM}>
                <FolderIcon size={15} className="text-ink-secondary" />
                Move to group
                <CaretRightIcon size={11} weight="bold" className="ml-auto text-ink-tertiary" />
              </ContextMenu.SubmenuTrigger>
              <ContextMenu.Portal>
                <ContextMenu.Positioner className="z-40" sideOffset={4} alignOffset={-5}>
                  <ContextMenu.Popup className="popover flex max-h-[320px] w-[200px] flex-col gap-0.5 overflow-y-auto rounded-[14px] bg-elevated p-[5px] text-x14 shadow-[var(--shadow-popover)] outline-none">
                    {folders.map((f) => (
                      <ContextMenu.Item
                        key={f.id}
                        className={ITEM}
                        disabled={home?.id === f.id}
                        onClick={() => moveToFolder(bot.id, f.id)}
                      >
                        <FolderIcon size={15} className="text-ink-secondary" />
                        <span className="min-w-0 flex-1 truncate">{f.name}</span>
                        {home?.id === f.id && <span className="text-x13 text-ink-tertiary">Here</span>}
                      </ContextMenu.Item>
                    ))}
                    {folders.length > 0 && <div className="mx-2 my-1 h-px bg-active" />}
                    <ContextMenu.Item className={ITEM} onClick={onNewFolder}>
                      <FolderPlusIcon size={15} className="text-ink-secondary" />
                      New group
                    </ContextMenu.Item>
                    {home && (
                      <ContextMenu.Item className={ITEM} onClick={() => moveToFolder(bot.id, null)}>
                        <FolderMinusIcon size={15} className="text-ink-secondary" />
                        Remove from {home.name}
                      </ContextMenu.Item>
                    )}
                  </ContextMenu.Popup>
                </ContextMenu.Positioner>
              </ContextMenu.Portal>
            </ContextMenu.SubmenuRoot>
            <div className="mx-2 my-1 h-px bg-active" />
            <ContextMenu.Item
              className={`${ITEM} text-danger`}
              onClick={() => ui.set({ deleteBotId: bot.id })}
            >
              <TrashIcon size={15} />
              Delete
            </ContextMenu.Item>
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

// A group's title: click to fold it, double-click or right-click to rename,
// and Delete puts its Bots back in the main list.
function FolderHeader({
  folder,
  count,
  unread,
  collapsed,
  renaming,
  onRenameStart,
  onRenameEnd,
}: {
  folder: Folder;
  count: number;
  unread: boolean;
  collapsed: boolean;
  renaming: boolean;
  onRenameStart: () => void;
  onRenameEnd: () => void;
}) {
  if (renaming)
    return (
      <div className="mt-1 flex h-7 items-center gap-1.5 px-2">
        <FolderIcon size={13} className="shrink-0 text-ink-tertiary" />
        <input
          autoFocus
          defaultValue={folder.name}
          aria-label="Group name"
          onFocus={(e) => e.target.select()}
          onBlur={(e) => {
            const v = e.target.value.trim();
            if (v && v !== folder.name) updateFolder(folder.id, { name: v });
            onRenameEnd();
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              e.currentTarget.value = folder.name;
              e.currentTarget.blur();
            }
          }}
          className="h-6 min-w-0 flex-1 rounded-[6px] bg-elevated px-1.5 text-[12px] font-medium text-ink shadow-[0_0_0_1px_var(--c-accent-ring)] outline-none"
        />
      </div>
    );
  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger
        render={
          <button
            onClick={() => updateFolder(folder.id, { collapsed: !folder.collapsed })}
            onDoubleClick={onRenameStart}
            aria-expanded={!collapsed}
            className="group mt-1 flex h-7 w-full items-center gap-1.5 rounded-[8px] px-2 text-left text-[12px] font-medium text-ink-tertiary transition-colors duration-[var(--duration-fast)] outline-none hover:bg-hover hover:text-ink-secondary data-[popup-open]:bg-hover focus-visible:shadow-[inset_0_0_0_1.5px_var(--c-accent-ring)]"
          />
        }
      >
        <CaretRightIcon
          size={10}
          weight="bold"
          className={`shrink-0 transition-transform duration-[var(--duration-fast)] ${collapsed ? "" : "rotate-90"}`}
        />
        <span className="min-w-0 truncate">{folder.name}</span>
        {count > 0 && <span className="text-ink-quaternary">{count}</span>}
        {collapsed && unread && <span className="ml-auto size-2 shrink-0 rounded-full bg-accent" />}
      </ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Positioner className="z-40">
          <ContextMenu.Popup className="popover flex w-[190px] flex-col gap-0.5 rounded-[14px] bg-elevated p-[5px] text-x14 shadow-[var(--shadow-popover)] outline-none">
            <ContextMenu.Item className={ITEM} onClick={() => ui.set({ createBotOpen: true, createBotIn: folder.id })}>
              <PlusIcon size={15} className="text-ink-secondary" />
              New bot here
            </ContextMenu.Item>
            <ContextMenu.Item className={ITEM} onClick={onRenameStart}>
              <PencilSimpleIcon size={15} className="text-ink-secondary" />
              Rename
            </ContextMenu.Item>
            <ContextMenu.Item className={`${ITEM} text-danger`} onClick={() => deleteFolder(folder.id)}>
              <TrashIcon size={15} />
              Ungroup
            </ContextMenu.Item>
          </ContextMenu.Popup>
        </ContextMenu.Positioner>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}
