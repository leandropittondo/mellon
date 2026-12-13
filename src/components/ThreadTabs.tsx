import { ContextMenu } from "@base-ui/react/context-menu";
import { Menu } from "@base-ui/react/menu";
import {
  ArchiveIcon,
  ArrowCounterClockwiseIcon,
  CaretDownIcon,
  CheckIcon,
  PencilSimpleIcon,
  PlusIcon,
  XIcon,
} from "@phosphor-icons/react";
import { motion } from "motion/react";
import { useState } from "react";
import type { Chat } from "../lib/bots";
import { spring } from "../lib/motion";

export type ThreadActions = {
  /** This Bot's threads, oldest first, archived ones included. */
  threads: Chat[];
  /** Threads open as tabs, in order. */
  tabs: string[];
  /** The thread on screen; none while a new thread is being started. */
  chatId?: string;
  onOpen: (id: string) => void;
  onNew: () => void;
  onClose: (id: string) => void;
  onArchive: (id: string, archived: boolean) => void;
  onRename: (id: string, title: string) => void;
};

const ITEM =
  "flex h-8 cursor-default items-center gap-2.5 rounded-[10px] px-2 outline-none select-none data-[highlighted]:bg-hover";

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return "Just now";
  if (m < 60) return `${m} min`;
  const h = Math.round(m / 60);
  return h < 24
    ? `${h} h`
    : new Date(t).toLocaleDateString([], { month: "short", day: "numeric" });
};

// A Bot's threads: separate conversations that share its memory and apps.
// Open ones sit as tabs; the list holds the rest, archived ones included.
export function ThreadTabs({
  botName,
  t,
}: {
  botName: string;
  t: ThreadActions;
}) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const byId = new Map(t.threads.map((c) => [c.id, c]));
  const tabs = t.tabs
    .map((id) => byId.get(id))
    .filter((c): c is Chat => !!c && !c.archived);
  const live = t.threads.filter((c) => !c.archived);
  const archived = t.threads.filter((c) => c.archived);
  if (tabs.length === 0 && live.length === 0 && archived.length === 0)
    return null;
  const draft = !t.chatId;

  return (
    <div className="pointer-events-auto flex min-w-0 items-center gap-0.5">
      <div
        className="flex min-w-0 items-center gap-1 overflow-x-auto pr-2.5 [mask-image:linear-gradient(to_right,black_calc(100%-10px),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="tablist"
        aria-label={`${botName} threads`}
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX))
            e.currentTarget.scrollLeft += e.deltaY;
        }}
      >
        {tabs.map((c) => (
          <Tab
            key={c.id}
            active={c.id === t.chatId}
            title={c.title}
            renaming={renaming === c.id}
            onOpen={() => t.onOpen(c.id)}
            onClose={() => t.onClose(c.id)}
            onRenameStart={() => setRenaming(c.id)}
            onRename={(title) => {
              setRenaming(null);
              if (title && title !== c.title) t.onRename(c.id, title);
            }}
            onArchive={() => t.onArchive(c.id, true)}
          />
        ))}
        {draft && tabs.length > 0 && (
          <Tab
            active
            title="New thread"
            onOpen={() => {}}
            onClose={() => t.onOpen(tabs[tabs.length - 1].id)}
          />
        )}
      </div>
      <button
        aria-label="New thread (⌘N)"
        title="New thread (⌘N)"
        onClick={t.onNew}
        className="flex size-8 shrink-0 items-center justify-center rounded-full text-ink-tertiary transition-colors duration-[var(--duration-fast)] hover:bg-hover hover:text-ink"
      >
        <PlusIcon size={15} />
      </button>
      <Menu.Root>
        <Menu.Trigger
          aria-label="All threads"
          title="All threads"
          className="flex size-8 shrink-0 items-center justify-center rounded-full text-ink-tertiary transition-colors duration-[var(--duration-fast)] outline-none hover:bg-hover hover:text-ink data-[popup-open]:bg-hover data-[popup-open]:text-ink"
        >
          <CaretDownIcon size={12} weight="bold" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner
            side="bottom"
            align="start"
            sideOffset={6}
            className="z-40"
          >
            <Menu.Popup className="popover flex max-h-[420px] w-[280px] flex-col gap-0.5 overflow-y-auto rounded-[16px] bg-elevated p-[5px] text-x14 shadow-[var(--shadow-popover)] outline-none">
              <Menu.Item className={ITEM} onClick={t.onNew}>
                <PlusIcon size={15} className="text-ink-secondary" />
                New thread with {botName}
              </Menu.Item>
              {live.length > 0 && <div className="mx-2 my-1 h-px bg-active" />}
              {[...live].reverse().map((c) => (
                <Menu.Item
                  key={c.id}
                  className={ITEM}
                  onClick={() => t.onOpen(c.id)}
                >
                  <span className="flex w-4 shrink-0 justify-center">
                    {c.id === t.chatId && (
                      <CheckIcon size={13} weight="bold" className="text-ink" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-ink">
                    {c.title}
                  </span>
                  <span className="shrink-0 text-x13 text-ink-tertiary">
                    {ago(c.createdAt)}
                  </span>
                </Menu.Item>
              ))}
              {archived.length > 0 && (
                <>
                  <div className="px-2 pt-2 pb-1 text-[12px] font-medium text-ink-tertiary">
                    Archived
                  </div>
                  {[...archived].reverse().map((c) => (
                    <Menu.Item
                      key={c.id}
                      className={`${ITEM} text-ink-tertiary`}
                      onClick={() => t.onOpen(c.id)}
                    >
                      <ArrowCounterClockwiseIcon
                        size={13}
                        className="w-4 shrink-0"
                      />
                      <span className="min-w-0 flex-1 truncate">{c.title}</span>
                      <span className="shrink-0 text-x13">Restore</span>
                    </Menu.Item>
                  ))}
                </>
              )}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </div>
  );
}

function Tab({
  active,
  title,
  renaming,
  onOpen,
  onClose,
  onRenameStart,
  onRename,
  onArchive,
}: {
  active: boolean;
  title: string;
  renaming?: boolean;
  onOpen: () => void;
  onClose: () => void;
  onRenameStart?: () => void;
  onRename?: (title: string) => void;
  onArchive?: () => void;
}) {
  const body = (
    <span
      role="tab"
      aria-selected={active}
      tabIndex={0}
      onClick={onOpen}
      onDoubleClick={onRenameStart}
      onKeyDown={(e) => e.key === "Enter" && onOpen()}
      onAuxClick={(e) => e.button === 1 && onClose()}
      ref={(el) => {
        if (el && active)
          el.scrollIntoView({ block: "nearest", inline: "nearest" });
      }}
      className={`group relative flex h-8 max-w-[180px] shrink-0 cursor-default items-center rounded-full pl-3 ${active ? "pr-1" : "pr-3"} text-x14 outline-none select-none focus-visible:shadow-[inset_0_0_0_1.5px_var(--c-accent-ring)] ${active ? "text-ink" : "text-ink-tertiary hover:text-ink-secondary"}`}
    >
      {active && (
        <motion.span
          layoutId="thread-tab"
          transition={spring.snappy}
          className="absolute inset-0 rounded-full bg-active"
        />
      )}
      {!active && (
        <span className="absolute inset-0 rounded-full transition-colors duration-[var(--duration-fast)] group-hover:bg-hover" />
      )}
      {renaming ? (
        <input
          autoFocus
          defaultValue={title}
          aria-label="Thread name"
          onFocus={(e) => e.target.select()}
          onClick={(e) => e.stopPropagation()}
          onBlur={(e) => onRename?.(e.target.value.trim())}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              e.currentTarget.value = title;
              e.currentTarget.blur();
            }
          }}
          className="relative w-[140px] bg-transparent text-ink outline-none"
        />
      ) : (
        <span className="relative truncate">{title}</span>
      )}
      <button
        aria-label={`Close ${title}`}
        title="Close tab"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        className={`flex size-5 shrink-0 items-center justify-center rounded-full text-ink-tertiary transition-opacity hover:text-ink ${active ? "relative ml-1 opacity-100 hover:bg-hover" : "absolute right-1.5 bg-pane opacity-0 shadow-[0_0_0_0.5px_var(--c-border-2)] group-hover:opacity-100 focus-visible:opacity-100"}`}
      >
        <XIcon size={10} weight="bold" />
      </button>
    </span>
  );
  if (!onArchive) return body;
  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger render={body} />
      <ContextMenu.Portal>
        <ContextMenu.Positioner className="z-40">
          <ContextMenu.Popup className="popover flex w-[190px] flex-col gap-0.5 rounded-[14px] bg-elevated p-[5px] text-x14 shadow-[var(--shadow-popover)] outline-none">
            <ContextMenu.Item className={ITEM} onClick={onRenameStart}>
              <PencilSimpleIcon size={15} className="text-ink-secondary" />
              Rename
            </ContextMenu.Item>
            <ContextMenu.Item className={ITEM} onClick={onClose}>
              <XIcon size={15} className="text-ink-secondary" />
              Close tab
            </ContextMenu.Item>
            <ContextMenu.Item className={ITEM} onClick={onArchive}>
              <ArchiveIcon size={15} className="text-ink-secondary" />
              Archive
            </ContextMenu.Item>
          </ContextMenu.Popup>
        </ContextMenu.Positioner>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}
