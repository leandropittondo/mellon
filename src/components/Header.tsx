import { Menu } from "@base-ui/react/menu";
import {
  CaretDownIcon,
  InfoIcon,
  PlusIcon,
  SquaresFourIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { botStore, ui } from "../lib/app";
import { preview, type Bot } from "../lib/bots";
import { spring } from "../lib/motion";
import { useStore } from "../lib/store";
import { AccountMenu } from "./AccountMenu";
import { BotAvatar } from "./BotAvatar";
import { Button } from "./ui/Button";
import { Dialog, DialogBody, DialogFooter, DialogHeader } from "./ui/Dialog";
import { toast } from "./ui/Toast";

const ROW =
  "flex h-9 cursor-default items-center gap-2.5 rounded-[11px] px-2 outline-none select-none data-[highlighted]:bg-hover";

// The bot switcher sits top left, clear of the traffic lights; Share and the
// account menu sit top right. On the home screen the crew under the composer
// does the switching, so only the account menu shows.
export function Header({
  bot,
  bots,
  home,
  previews,
  onSelect,
  onToggleDetails,
  children,
}: {
  bot: Bot;
  bots: Bot[];
  home: boolean;
  previews: Record<string, string | undefined>;
  onSelect: (id: string) => void;
  onToggleDetails: () => void;
  children?: React.ReactNode;
}) {
  const unread = useStore(botStore, (s) => s.unread);
  const others = unread.filter((id) => id !== bot.id).length;
  const [deleting, setDeleting] = useState<Bot | null>(null);
  const primary = bots[0];
  return (
    <header
      className="pointer-events-none absolute inset-x-0 top-0 z-10 flex h-14 items-center pr-3 pl-[84px]"
      data-tauri-drag-region
    >
      <AnimatePresence initial={false}>
        {!home && (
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
                      <Menu.Item className={`${ROW} text-danger`} onClick={() => setDeleting(bot)}>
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
      <div className="pointer-events-auto ml-auto flex items-center gap-2">
        {!home && (
          <button className="island h-9 rounded-full bg-elevated px-4 text-x15 shadow-[var(--shadow-inline)]">
            Share
          </button>
        )}
        <AccountMenu />
      </div>
      {children}
      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)} size="sm">
        <DialogHeader title={`Delete ${deleting?.name ?? ""}?`} />
        <DialogBody>
          <p className="m-0 text-center text-x14 text-ink-secondary">
            This deletes the Bot and its conversation. This can't be undone.
          </p>
        </DialogBody>
        <DialogFooter>
          <Button className="flex-1" onClick={() => setDeleting(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            className="flex-1"
            onClick={() => {
              const id = deleting!.id;
              botStore.set((s) => ({
                bots: s.bots.filter((b) => b.id !== id),
                sections: s.sections
                  .map((x) => ({ ...x, botIds: x.botIds.filter((b) => b !== id) }))
                  .filter((x) => x.botIds.length),
              }));
              onSelect(primary.id);
              setDeleting(null);
              toast("Bot deleted");
            }}
          >
            Delete
          </Button>
        </DialogFooter>
      </Dialog>
    </header>
  );
}
