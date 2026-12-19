import { Menu } from "@base-ui/react/menu";
import {
  ArchiveIcon,
  ArrowCounterClockwiseIcon,
  CheckIcon,
  DotsThreeIcon,
  GearSixIcon,
  InfoIcon,
  PencilSimpleIcon,
  PlusIcon,
  XIcon,
} from "@phosphor-icons/react";
import { ui } from "../lib/app";
import type { Bot, Chat } from "../lib/bots";
import { isSideChat, lastAt } from "../lib/chats";

export type ChatActions = {
  /** This Bot's chats, archived ones included. */
  chats: Chat[];
  /** The chat on screen; none while a new one is being started. */
  chatId?: string;
  /** The conversation the Bot opens on. */
  mainId?: string;
  onOpen: (id: string | undefined) => void;
  onArchive: (id: string) => void;
  onRename: (id: string, title: string) => void;
};

const ITEM =
  "flex h-8 shrink-0 cursor-default items-center gap-2.5 rounded-[10px] px-2 outline-none select-none data-[highlighted]:bg-hover";

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return "Just now";
  if (m < 60) return `${m} min`;
  const h = Math.round(m / 60);
  return h < 24
    ? `${h} h`
    : new Date(t).toLocaleDateString([], { month: "short", day: "numeric" });
};

/** Says which chat is on screen when it isn't the Bot's conversation, with the
 * way back to it. Also where a chat is renamed. */
export function ChatTitle({ t, renaming, onRenamed }: { t: ChatActions; renaming: boolean; onRenamed: () => void }) {
  const chat = t.chats.find((c) => c.id === t.chatId);
  if (chat && renaming)
    return (
      <input
        autoFocus
        defaultValue={chat.title}
        aria-label="Chat name"
        onFocus={(e) => e.target.select()}
        onBlur={(e) => {
          const title = e.target.value.trim();
          if (title && title !== chat.title) t.onRename(chat.id, title);
          onRenamed();
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            e.currentTarget.value = chat.title;
            e.currentTarget.blur();
          }
        }}
        className="pointer-events-auto h-8 w-[220px] min-w-0 rounded-full bg-hover px-3 text-x14 text-ink shadow-[0_0_0_1.5px_var(--c-accent-ring)] outline-none"
      />
    );
  if (!t.mainId || t.chatId === t.mainId) return null;
  return (
    <span className="pointer-events-auto flex h-8 min-w-0 items-center gap-1 rounded-full bg-hover pr-1.5 pl-3 text-x14 text-ink-secondary">
      <span className="truncate">{chat?.title ?? "New chat"}</span>
      <button
        aria-label="Back to the conversation"
        title="Back to the conversation"
        onClick={() => t.onOpen(t.mainId)}
        className="flex size-5 shrink-0 items-center justify-center rounded-full text-ink-tertiary transition-colors duration-[var(--duration-fast)] hover:bg-hover hover:text-ink"
      >
        <XIcon size={10} weight="bold" />
      </button>
    </span>
  );
}

/** Everything about the Bot on screen: its settings, its routines and files, and
 * its chats, which share its memory and apps. */
export function BotMenu({ bot, t, onRename, onDetails }: { bot: Bot; t: ChatActions; onRename: () => void; onDetails: () => void }) {
  const recent = [...t.chats].sort((a, b) => lastAt(b) - lastAt(a));
  const live = recent.filter((c) => !c.archived);
  const groups: [string, Chat[]][] = [
    ["Chats", live.filter((c) => !isSideChat(c))],
    ["Tasks and routines", live.filter(isSideChat)],
    ["Archived", recent.filter((c) => c.archived)],
  ];
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={`${bot.name}: chats and settings`}
        title={`${bot.name}: chats and settings`}
        className="flex size-9 items-center justify-center rounded-full text-ink-tertiary transition-colors duration-[var(--duration-fast)] outline-none hover:bg-hover hover:text-ink data-[popup-open]:bg-hover data-[popup-open]:text-ink"
      >
        <DotsThreeIcon size={20} weight="bold" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="bottom" align="end" sideOffset={6} className="z-40">
          <Menu.Popup className="popover flex max-h-[min(480px,100vh-80px)] w-[290px] flex-col gap-0.5 overflow-y-auto rounded-[16px] bg-elevated p-[5px] text-x14 shadow-[var(--shadow-popover)] outline-none">
            <Menu.Item className={ITEM} onClick={() => t.onOpen(undefined)}>
              <PlusIcon size={15} className="text-ink-secondary" />
              New chat
              <span className="ml-auto text-x13 text-ink-tertiary">⌘N</span>
            </Menu.Item>
            {t.chatId && (
              <>
                {/* After the menu gives the focus back, or the field loses it. */}
                <Menu.Item className={ITEM} onClick={() => setTimeout(onRename, 50)}>
                  <PencilSimpleIcon size={15} className="text-ink-secondary" />
                  Rename this chat
                </Menu.Item>
                <Menu.Item className={ITEM} onClick={() => t.onArchive(t.chatId!)}>
                  <ArchiveIcon size={15} className="text-ink-secondary" />
                  Archive this chat
                </Menu.Item>
              </>
            )}
            <div className="mx-2 my-1 h-px shrink-0 bg-active" />
            <Menu.Item className={ITEM} onClick={() => ui.set({ manageBotId: bot.id })}>
              <GearSixIcon size={15} className="text-ink-secondary" />
              Customize {bot.name}
              <span className="ml-auto text-x13 text-ink-tertiary">⌘I</span>
            </Menu.Item>
            <Menu.Item className={ITEM} onClick={onDetails}>
              <InfoIcon size={15} className="text-ink-secondary" />
              Routines and files
            </Menu.Item>
            {groups
              .filter(([, list]) => list.length)
              .map(([name, list]) => (
                <div key={name} className="flex flex-col gap-0.5">
                  <div className="px-2 pt-2 pb-1 text-[12px] font-medium text-ink-tertiary">{name}</div>
                  {list.map((c) => (
                    <Menu.Item key={c.id} className={ITEM} onClick={() => t.onOpen(c.id)}>
                      <span className="flex w-4 shrink-0 justify-center">
                        {c.archived ? (
                          <ArrowCounterClockwiseIcon size={13} className="text-ink-tertiary" />
                        ) : (
                          c.id === t.chatId && <CheckIcon size={13} weight="bold" className="text-ink" />
                        )}
                      </span>
                      <span className={`min-w-0 flex-1 truncate ${c.archived ? "text-ink-tertiary" : "text-ink"}`}>{c.title}</span>
                      <span className="shrink-0 text-x13 text-ink-tertiary">{c.archived ? "Restore" : ago(lastAt(c))}</span>
                    </Menu.Item>
                  ))}
                </div>
              ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
