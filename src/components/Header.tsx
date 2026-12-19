import { Menu } from "@base-ui/react/menu";
import {
  CaretDownIcon,
  GearSixIcon,
  InfoIcon,
  PlusIcon,
  SidebarSimpleIcon,
  SquaresFourIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { botStore, prefs, ui } from "../lib/app";
import { preview, type Bot } from "../lib/bots";
import { ChatHistory, ChatTitle, type ChatActions } from "./ChatHistory";
import { spring } from "../lib/motion";
import { useStore } from "../lib/store";
import { AccountMenu } from "./AccountMenu";
import { BotAvatar } from "./BotAvatar";

const ROW =
  "flex h-9 cursor-default items-center gap-2.5 rounded-[11px] px-2 outline-none select-none data-[highlighted]:bg-hover";

// Top left, clear of the traffic lights: the bot switcher. Top right: the
// Bot's earlier chats, its settings, its routines and files, and the menu. On the home screen the crew under the composer does
// the switching, so the switcher steps aside.
export function Header({
  bot,
  bots,
  home,
  rail,
  previews,
  history,
  onSelect,
  onToggleDetails,
}: {
  bot: Bot;
  bots: Bot[];
  home: boolean;
  /** The list of Bots is open, so it does the switching. */
  rail: boolean;
  previews: Record<string, string | undefined>;
  history: ChatActions;
  onSelect: (id: string) => void;
  onToggleDetails: () => void;
}) {
  const unread = useStore(botStore, (s) => s.unread);
  const others = unread.filter((id) => id !== bot.id).length;
  const primary = bots[0];
  const [renaming, setRenaming] = useState<string | null>(null);
  return (
    <header
      className={`absolute inset-x-0 top-0 z-10 flex h-14 items-center pr-3 ${home ? "" : "bg-gradient-to-b from-pane from-75% to-transparent"} ${rail ? "pl-3" : "pl-[84px]"}`}
      // The empty bar is the title bar: it catches the mouse so the window can
      // be dragged by it, and double-click zooms as in other Mac apps.
      data-tauri-drag-region
    >
      {!rail && (
        <ToolButton label="Show bots (⌃⌘S)" onClick={() => prefs.set({ railOpen: true })}>
          <SidebarSimpleIcon size={17} />
        </ToolButton>
      )}
      <AnimatePresence initial={false}>
        {!rail && (!home || history.chats.length > 0) && (
          <motion.div
            key="switcher"
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -6, transition: { duration: 0.12 } }}
            transition={spring.pill}
            className="pointer-events-auto"
          >
            <Menu.Root>
              <Menu.Trigger
                aria-label="Switch bot"
                className="island group relative flex h-9 items-center gap-2 rounded-full bg-elevated pr-3 pl-1.5 text-x15 shadow-[var(--shadow-inline)] outline-none data-[popup-open]:bg-elevated-hover"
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
                <CaretDownIcon size={11} weight="bold" className="text-ink-tertiary" />
                {others > 0 && (
                  <span className="chip-pop absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-accent shadow-[0_0_0_2px_var(--c-pane)]" />
                )}
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner side="bottom" align="start" sideOffset={6} className="z-40">
                  <Menu.Popup className="popover flex w-[264px] flex-col gap-0.5 rounded-[16px] bg-elevated p-[5px] text-x14 leading-[20px] shadow-[var(--shadow-popover)] outline-none">
                    {bots.map((b) => (
                      <Menu.Item
                        key={b.id}
                        onClick={() => onSelect(b.id)}
                        className={`${ROW} h-12 ${b.id === bot.id ? "bg-active" : ""}`}
                      >
                        <BotAvatar bot={b} size={28} follow={false} />
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-ink">{b.name}</span>
                          <span className="truncate text-x13 text-ink-tertiary">
                            {previews[b.id] ? preview(previews[b.id]!) : "No messages yet"}
                          </span>
                        </span>
                        {unread.includes(b.id) && <span className="size-2 shrink-0 rounded-full bg-accent" />}
                      </Menu.Item>
                    ))}
                    <div className="mx-2 my-1 h-px bg-active" />
                    <Menu.Item className={ROW} onClick={() => ui.set({ manageBotId: bot.id })}>
                      <GearSixIcon size={16} className="text-ink-secondary" />
                      Customize {bot.name}
                    </Menu.Item>
                    <Menu.Item className={ROW} onClick={onToggleDetails}>
                      <InfoIcon size={16} className="text-ink-secondary" />
                      Routines and files
                    </Menu.Item>
                    <Menu.Item className={ROW} onClick={() => ui.set({ createBotOpen: true })}>
                      <PlusIcon size={16} className="text-ink-secondary" />
                      New bot
                    </Menu.Item>
                    <Menu.Item
                      className={ROW}
                      onClick={() => ui.set({ connectAppsOpen: true, connectForBot: null, connectTo: null })}
                    >
                      <SquaresFourIcon size={16} className="text-ink-secondary" />
                      Connect apps
                    </Menu.Item>
                    {bot.id !== primary.id && (
                      <Menu.Item className={`${ROW} text-danger`} onClick={() => ui.set({ deleteBotId: bot.id })}>
                        <TrashIcon size={16} />
                        Delete {bot.name}
                      </Menu.Item>
                    )}
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </motion.div>
        )}
      </AnimatePresence>
      {rail && (!home || history.chats.length > 0) && (
        <span className="mr-1 flex shrink-0 items-center gap-2 pl-1 text-x15 font-medium text-ink">
          <BotAvatar bot={bot} size={22} follow={false} />
          {bot.name}
        </span>
      )}
      <div className="ml-1.5 flex min-w-0 flex-1 items-center">
        <ChatTitle t={history} renaming={!!renaming && renaming === history.chatId} onRenamed={() => setRenaming(null)} />
      </div>
      <div className="pointer-events-auto ml-2 flex shrink-0 items-center gap-2">
        <ChatHistory botName={bot.name} t={history} onRename={() => setRenaming(history.chatId ?? null)} />
        {(!home || history.chats.length > 0) && (
          <ToolButton label={`Customize ${bot.name} (⌘I)`} onClick={() => ui.set({ manageBotId: bot.id })}>
            <GearSixIcon size={17} />
          </ToolButton>
        )}
        <ToolButton label={`${bot.name}: routines and files`} onClick={onToggleDetails}>
          <SidebarSimpleIcon size={17} className="-scale-x-100" />
        </ToolButton>
        <AccountMenu />
      </div>
    </header>
  );
}

function ToolButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex size-9 items-center justify-center rounded-full text-ink-tertiary transition-colors duration-[var(--duration-fast)] hover:bg-hover hover:text-ink"
    >
      {children}
    </button>
  );
}
