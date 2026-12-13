import { Menu } from "@base-ui/react/menu";
import { Popover } from "@base-ui/react/popover";
import {
  CaretDownIcon,
  ClockCounterClockwiseIcon,
  GearSixIcon,
  InfoIcon,
  NotePencilIcon,
  PlusIcon,
  SidebarSimpleIcon,
  SquaresFourIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { botStore, prefs, ui } from "../lib/app";
import { preview, type Bot, type Chat } from "../lib/bots";
import { spring } from "../lib/motion";
import { useStore } from "../lib/store";
import { AccountMenu } from "./AccountMenu";
import { BotAvatar } from "./BotAvatar";

const ROW =
  "flex h-9 cursor-default items-center gap-2.5 rounded-[11px] px-2 outline-none select-none data-[highlighted]:bg-hover";

// Top left, clear of the traffic lights: the bot switcher, then buttons for
// the Bot's settings, a new chat and earlier chats. Share and the account menu
// sit top right. On the home screen the crew under the composer does the
// switching, so the switcher and Share step aside.
export function Header({
  bot,
  bots,
  home,
  rail,
  previews,
  chats,
  chatId,
  onNewChat,
  onOpenChat,
  onSelect,
  onToggleDetails,
  children,
}: {
  bot: Bot;
  bots: Bot[];
  home: boolean;
  /** The list of Bots is open, so it does the switching. */
  rail: boolean;
  previews: Record<string, string | undefined>;
  /** This Bot's chats, oldest first. */
  chats: Chat[];
  chatId?: string;
  onNewChat: () => void;
  onOpenChat: (id: string) => void;
  onSelect: (id: string) => void;
  onToggleDetails: () => void;
  children?: React.ReactNode;
}) {
  const unread = useStore(botStore, (s) => s.unread);
  const others = unread.filter((id) => id !== bot.id).length;
  const primary = bots[0];
  return (
    <header
      className={`absolute inset-x-0 top-0 z-10 flex h-14 items-center pr-3 ${rail ? "pl-3" : "pl-[84px]"}`}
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
        {!home && !rail && (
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
                      {bot.name} details
                    </Menu.Item>
                    <Menu.Item className={ROW} onClick={() => ui.set({ createBotOpen: true })}>
                      <PlusIcon size={16} className="text-ink-secondary" />
                      New bot
                    </Menu.Item>
                    <Menu.Item
                      className={ROW}
                      onClick={() => ui.set({ connectAppsOpen: true, connectForBot: null })}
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
      {rail && !home && (
        <span className="mr-1 flex items-center gap-2 pl-1 text-x15 font-medium text-ink">
          <BotAvatar bot={bot} size={22} follow={false} />
          {bot.name}
        </span>
      )}
      <div className="pointer-events-auto ml-1.5 flex items-center gap-0.5">
        {!home && (
          <>
            <ToolButton label={`Customize ${bot.name}`} onClick={() => ui.set({ manageBotId: bot.id })}>
              <GearSixIcon size={17} />
            </ToolButton>
            <ToolButton label="New chat" onClick={onNewChat}>
              <NotePencilIcon size={17} />
            </ToolButton>
          </>
        )}
        {chats.length > 0 && <History chats={chats} chatId={chatId} onOpen={onOpenChat} />}
      </div>
      <div className="pointer-events-auto ml-auto flex items-center gap-2">
        {!home && (
          <button className="island h-9 rounded-full bg-elevated px-4 text-x15 shadow-[var(--shadow-inline)]">
            Share
          </button>
        )}
        <AccountMenu />
      </div>
      {children}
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

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return "Just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : new Date(t).toLocaleDateString();
};

// Earlier chats with this Bot, newest first.
function History({
  chats,
  chatId,
  onOpen,
}: {
  chats: Chat[];
  chatId?: string;
  onOpen: (id: string) => void;
}) {
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label="Earlier chats"
        title="Earlier chats"
        className="flex size-9 items-center justify-center rounded-full text-ink-tertiary transition-colors duration-[var(--duration-fast)] outline-none hover:bg-hover hover:text-ink data-[popup-open]:bg-hover data-[popup-open]:text-ink"
      >
        <ClockCounterClockwiseIcon size={17} />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} className="z-40">
          <Popover.Popup className="popover flex max-h-[360px] w-[280px] flex-col gap-0.5 overflow-y-auto rounded-[16px] bg-elevated p-[5px] text-x14 shadow-[var(--shadow-popover)] outline-none">
            {[...chats].reverse().map((c) => (
              <Popover.Close
                key={c.id}
                onClick={() => onOpen(c.id)}
                className={`flex flex-col items-start rounded-[11px] px-2.5 py-2 text-left outline-none hover:bg-hover ${c.id === chatId ? "bg-active" : ""}`}
              >
                <span className="w-full truncate text-ink">{c.title}</span>
                <span className="text-x13 text-ink-tertiary">{ago(c.createdAt)}</span>
              </Popover.Close>
            ))}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
