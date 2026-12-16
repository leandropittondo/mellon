import { motion } from "motion/react";
import { Menu } from "@base-ui/react/menu";
import { Tabs } from "@base-ui/react/tabs";
import { BrowserIcon, ClockIcon, DotsThreeIcon, GearSixIcon, XIcon } from "@phosphor-icons/react";
import type { Attachment, Bot } from "../lib/bots";
import { showBrowser } from "../lib/browser";
import { running } from "../lib/chats";
import { useCollection } from "../lib/db";
import { ui } from "../lib/app";
import { describe, nextRun, type Routine, routines, runRoutine, setEnabled } from "../lib/routines";
import { useStore } from "../lib/store";
import { isTauri } from "../lib/tauri";
import { goTo } from "../lib/view";
import { BotAvatar } from "./BotAvatar";
import { Library } from "./Library";
import { Switch } from "./ui/Controls";
import { toast } from "./ui/Toast";

// Geometry: a 320px docked pane on the chrome background with a
// 0.5px leading border. Its width animates over 0.3s while the content keeps a
// fixed width, so nothing reflows as it opens.
export const PANEL_WIDTH = 320;
const PANE_EASE = [0.2, 0, 0, 1] as const;

export function DetailsPanel({
  bot,
  onOpenFile,
  onClose,
}: {
  bot: Bot;
  onOpenFile: (a: Attachment) => void;
  onClose: () => void;
}) {
  return (
    <motion.aside
      initial={{ width: 0 }}
      animate={{ width: PANEL_WIDTH }}
      exit={{ width: 0 }}
      transition={{ duration: 0.3, ease: PANE_EASE }}
      className="relative h-full shrink-0 overflow-hidden"
    >
      <div
        className="absolute inset-y-0 left-0 flex flex-col border-l-[0.5px] border-border-3 bg-chrome-pane"
        style={{ width: PANEL_WIDTH }}
      >
        <div className="absolute inset-x-0 top-0 h-14" data-tauri-drag-region />
        <PanelButton label="Manage" onClick={() => ui.set({ manageBotId: bot.id })} className="top-3 left-2.5">
          <GearSixIcon size={18} />
        </PanelButton>
        <PanelButton label="Close" onClick={onClose} className="top-3 right-3">
          <XIcon size={18} />
        </PanelButton>

        <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto pt-[68px] pb-6 [scrollbar-width:none]">
          <BotAvatar bot={bot} size={64} follow="always" />
          <p className="mt-[19px] text-x17 leading-[22px] font-medium">
            {bot.name}
          </p>
          <Tabs.Root
            defaultValue="activity"
            className="mt-[19px] flex w-full flex-col items-center"
          >
            <Tabs.List className="relative flex text-x14">
              <Tab value="activity">Activity</Tab>
              <Tab value="library">Library</Tab>
              <Tabs.Indicator className="absolute top-0 left-[var(--active-tab-left)] h-[26px] w-[var(--active-tab-width)] rounded-full bg-hover transition-[left,width] duration-300 ease-[cubic-bezier(0.2,0,0,1)]" />
            </Tabs.List>
            <Tabs.Panel value="activity" className="w-full px-4 pt-[21px]">
              <Activity bot={bot} />
            </Tabs.Panel>
            <Tabs.Panel value="library" className="w-full px-4 pt-5">
              <Library bot={bot} onOpen={onOpenFile} />
            </Tabs.Panel>
          </Tabs.Root>
        </div>
      </div>
    </motion.aside>
  );
}

function Activity({ bot }: { bot: Bot }) {
  const mine = useCollection(routines).filter((r) => r.botId === bot.id);
  return (
    <div className="flex flex-col gap-[26px]">
      <Section
        title="Routines"
        action={
          <button
            onClick={() => ui.set({ routine: { botId: bot.id } })}
            className="text-x13 text-ink-secondary transition-colors hover:text-ink"
          >
            New
          </button>
        }
      >
        {mine.map((r) => (
          <RoutineCard key={r.id} r={r} />
        ))}
        {mine.length === 0 && (
          <p className="m-0 px-2.5 text-x14 leading-[20px] text-ink-tertiary">
            {bot.name} can do things on its own at set times, like a summary every morning. Create one here or ask for it in a chat.
          </p>
        )}
      </Section>

      {isTauri && (
        <Section title="Browser">
          <Card as="button" className="h-11 w-full text-left" onClick={() => openBrowser(bot)}>
            <BrowserIcon size={16} className="text-ink-secondary" />
            <span className="text-x14">Show {bot.name}'s browser</span>
          </Card>
        </Section>
      )}
    </div>
  );
}

async function openBrowser(bot: Bot) {
  if (!(await showBrowser(bot.id).catch(() => false)))
    toast(`${bot.name} has no page open`, { description: "Ask it to look at a website first" });
}

const RESULT = { told: "Last time it wrote to you", quiet: "Nothing new last time", failed: "Last time it failed", stopped: "Last time it was stopped" };

function RoutineCard({ r }: { r: Routine }) {
  const busy = useStore(running, (s) => !!r.chatId && r.chatId in s.chats);
  const last = r.runs[0];
  return (
    <Card className="min-h-14 py-2">
      <ClockIcon size={16} className="shrink-0 text-ink-secondary" />
      <button className="flex min-w-0 flex-1 flex-col text-left outline-none" onClick={() => ui.set({ routine: { botId: r.botId, id: r.id } })}>
        <span className="w-full truncate text-x14 leading-[18px]">{r.title}</span>
        <span className="text-x13 leading-[17px] text-ink-secondary">{describe(r.schedule)}</span>
        <span className={`text-x13 leading-[17px] ${last?.result === "failed" ? "text-danger" : "text-ink-tertiary"}`}>
          {busy ? "Running now" : last ? RESULT[last.result] : r.enabled ? "Hasn't run yet" : "Paused"}
        </span>
      </button>
      <Menu.Root>
        <Menu.Trigger
          aria-label={`Options of ${r.title}`}
          className="flex size-7 shrink-0 items-center justify-center rounded-full text-ink-tertiary outline-none transition-colors hover:bg-hover hover:text-ink data-[popup-open]:bg-hover"
        >
          <DotsThreeIcon size={18} weight="bold" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner side="bottom" align="end" sideOffset={4} className="z-40">
            <Menu.Popup className="popover flex w-[180px] flex-col gap-0.5 rounded-[16px] bg-elevated p-1.5 text-x14 leading-5 shadow-[var(--shadow-popover)] outline-none">
              <MenuRow onClick={() => void runRoutine(r.id)} disabled={busy}>
                Run now
              </MenuRow>
              {r.chatId && <MenuRow onClick={() => goTo(r.chatId!)}>Open its chat</MenuRow>}
              <MenuRow onClick={() => ui.set({ routine: { botId: r.botId, id: r.id } })}>Edit</MenuRow>
              <MenuRow
                danger
                onClick={() => {
                  routines.remove(r.id);
                  toast("Routine deleted", { action: { label: "Undo", onClick: () => routines.add(r) } });
                }}
              >
                Delete
              </MenuRow>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <Switch
        checked={r.enabled}
        label={r.title}
        onChange={(on) => {
          if (on && nextRun(r.schedule) === undefined) ui.set({ routine: { botId: r.botId, id: r.id } });
          else setEnabled(r, on);
        }}
      />
    </Card>
  );
}

function MenuRow({ children, danger, ...rest }: { children: React.ReactNode; danger?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <Menu.Item
      {...rest}
      className={`flex h-8 items-center rounded-[10px] px-2.5 outline-none data-[disabled]:text-ink-tertiary data-[highlighted]:bg-hover ${danger ? "text-danger" : "text-ink"}`}
    >
      {children}
    </Menu.Item>
  );
}

function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex h-4 items-center justify-between px-2.5">
        <h3 className="text-x14 text-ink-secondary">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function Card({
  as: Tag = "div",
  className = "",
  onClick,
  children,
}: {
  as?: "div" | "button";
  className?: string;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <Tag
      onClick={onClick}
      className={`flex items-center gap-3 rounded-xl bg-elevated px-2.5 shadow-[0_0_0_0.5px_var(--c-border-3)] ${Tag === "button" ? "island" : ""} ${className}`}
    >
      {children}
    </Tag>
  );
}

function Tab({
  value,
  children,
}: {
  value: string;
  children: React.ReactNode;
}) {
  return (
    <Tabs.Tab
      value={value}
      className="relative z-10 h-[26px] rounded-full px-[11px] text-ink-secondary transition-colors duration-150 data-[active]:text-ink"
    >
      {children}
    </Tabs.Tab>
  );
}

function PanelButton({
  label,
  onClick,
  className,
  children,
}: {
  label: string;
  onClick?: () => void;
  className: string;
  children: React.ReactNode;
}) {
  return (
    <button
      aria-label={label}
      onClick={onClick}
      className={`island absolute z-10 flex size-9 items-center justify-center rounded-full bg-elevated text-ink-secondary shadow-[var(--shadow-inline)] transition-colors hover:text-ink ${className}`}
    >
      {children}
    </button>
  );
}
