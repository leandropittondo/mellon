import { useRef } from "react";
import { Menu } from "@base-ui/react/menu";
import { Popover } from "@base-ui/react/popover";
import {
  CaretDownIcon,
  CheckIcon,
  LockSimpleIcon,
  PencilSimpleIcon,
  PlusIcon,
  TrashIcon,
  XIcon,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { addAccount, botStore, ui, updateBot } from "../../lib/app";
import { appById } from "../../lib/apps";
import { useCollection } from "../../lib/db";
import { skills } from "../../lib/skills";
import { useStore } from "../../lib/store";
import { AVATAR_COLORS, textOn, type Bot } from "../../lib/bots";
import { AvatarPicker } from "../AvatarPicker";
import { BotAvatar } from "../BotAvatar";
import { Card, Section } from "../settings/parts";
import { Dialog } from "../ui/Dialog";
import { toast } from "../ui/Toast";
import { AppTile } from "./AppTile";
import { Stack } from "../ui/Stack";
import { ConnectAppsPanel } from "./ConnectAppsDialog";

const CATEGORIES = [
  "Personal",
  "Work",
  "Research",
  "Writing",
  "Finance",
  "Engineering",
];
const MAX_DESCRIPTION = 160;

export function ManageBotDialog() {
  const id = useStore(ui, (s) => s.manageBotId);
  const bot = useStore(botStore, (s) => s.bots.find((b) => b.id === id));
  const coverColor = bot?.accent.startsWith("#") ? bot.accent : "var(--c-ink)";
  // Adding an app slides this window over to the app list; back returns here.
  const apps = useStore(ui, (s) => s.connectAppsOpen && !!id && s.connectForBot === id);
  const back = () => ui.set({ connectAppsOpen: false, connectForBot: null });
  // Settings unmount while the app list shows; come back where you were.
  const scroll = useRef(0);

  return (
    <Dialog
      open={!!bot}
      onOpenChange={(o) => {
        if (o) return;
        // Esc on the app list steps back instead of closing everything.
        if (apps) back();
        else ui.set({ manageBotId: null });
      }}
      size="lg"
      className="h-[min(720px,100vh-32px)]"
    >
      {bot && (
        <Stack depth={apps ? 1 : 0} pageKey={apps ? "apps" : "settings"}>
        {apps ? (
          <ConnectAppsPanel botId={bot.id} onBack={back} />
        ) : (
        <div
          ref={(el) => {
            if (el) el.scrollTop = scroll.current;
          }}
          onScroll={(e) => (scroll.current = e.currentTarget.scrollTop)}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <div
            className="relative h-[132px] shrink-0"
            style={{
              background: `radial-gradient(120% 140% at 15% 0%, color-mix(in srgb, ${coverColor} 55%, white), ${coverColor} 70%)`,
            }}
          >
            <div className="absolute top-2.5 right-2.5 flex gap-1.5">
              <CoverButton label="Close" onClick={() => ui.set({ manageBotId: null })}>
                <XIcon size={16} />
              </CoverButton>
            </div>
          </div>

          <div className="px-6">
            {/* The mascot sits in a round badge cut out of the cover. */}
            <AvatarButton bot={bot} />
            <input
              key={bot.id + "name"}
              defaultValue={bot.name}
              aria-label="Bot name"
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v && v !== bot.name) updateBot(bot.id, { name: v });
                else e.target.value = bot.name;
              }}
              onKeyDown={(e) =>
                e.key === "Enter" && (e.target as HTMLInputElement).blur()
              }
              className="-mx-2 mt-2 block w-[calc(100%+16px)] rounded-[10px] bg-transparent px-2 py-0.5 text-x22 leading-8 font-medium tracking-tight text-ink transition-colors outline-none hover:bg-hover focus:bg-hover"
            />
            <textarea
              key={bot.id + "desc"}
              defaultValue={bot.description ?? ""}
              maxLength={MAX_DESCRIPTION}
              rows={2}
              placeholder="What does this bot do? For example: plans my week and keeps my inbox tidy"
              aria-label="Bot description"
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v !== (bot.description ?? "")) {
                  updateBot(bot.id, { description: v });
                  toast("Description saved");
                }
              }}
              className="-mx-2 block w-[calc(100%+16px)] resize-none rounded-[10px] bg-transparent px-2 py-1 text-x15 leading-[21px] text-ink-secondary transition-colors outline-none placeholder:text-ink-quaternary hover:bg-hover focus:bg-hover"
            />
            <div className="mt-3 flex flex-wrap gap-1.5">
              <span className="flex h-7 items-center gap-1.5 rounded-full bg-secondary px-3 text-x13 text-ink-secondary">
                <LockSimpleIcon size={12} />
                Private to you
              </span>
              <CategoryChip
                value={bot.category}
                onChange={(c) => updateBot(bot.id, { category: c })}
              />
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-6 px-2">
            <Memory bot={bot} />
            <Skills bot={bot} />
            <BotApps bot={bot} />
            {bot.id !== botStore.get().bots[0].id && (
              <button
                onClick={() => ui.set({ deleteBotId: bot.id })}
                className="mx-auto flex h-8 items-center gap-1.5 rounded-full px-3 text-x13 text-ink-tertiary transition-colors duration-[120ms] hover:bg-danger/10 hover:text-danger"
              >
                <TrashIcon size={13} />
                Delete {bot.name}
              </button>
            )}
          </div>
        </div>
        )}
        </Stack>
      )}
    </Dialog>
  );
}

// Which apps, and which of their accounts, the Bot may use. One switch gives
// it everything you have connected.
function BotApps({ bot }: { bot: Bot }) {
  const accounts = useStore(botStore, (s) => s.accounts);
  const connected = useStore(botStore, (s) => s.connected);
  const mine = bot.accountIds ?? [];
  const toggle = (id: string) =>
    updateBot(bot.id, {
      accountIds: mine.includes(id) ? mine.filter((x) => x !== id) : [...mine, id],
    });
  return (
    <Section title="Apps">
      <Card>
        <label className="flex h-[52px] cursor-default items-center gap-3 px-4">
          <span className="flex-1 text-x15 text-ink">All connected apps</span>
          <span className="text-x13 text-ink-tertiary">
            {connected.length} {connected.length === 1 ? "app" : "apps"}
          </span>
          <Toggle on={!!bot.allApps} onChange={(v) => updateBot(bot.id, { allApps: v })} label="Use all connected apps" />
        </label>
        <AnimatePresence initial={false}>
          {!bot.allApps && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
              className="overflow-hidden"
            >
              {(bot.connectors ?? []).map((cid) => {
                const app = appById(cid);
                if (!app) return null;
                const appAccounts = accounts.filter((a) => a.appId === cid);
                return (
                  <div key={cid} className="group border-t-[0.5px] border-border-3 px-4 py-3">
                    <div className="flex items-center gap-3">
                      <AppTile app={app} size={28} />
                      <span className="flex-1 truncate text-x15 text-ink">{app.name}</span>
                      <button
                        aria-label={`Remove ${app.name}`}
                        onClick={() =>
                          updateBot(bot.id, {
                            connectors: bot.connectors!.filter((x) => x !== cid),
                            accountIds: mine.filter((x) => !appAccounts.some((a) => a.id === x)),
                          })
                        }
                        className="flex size-7 items-center justify-center rounded-full text-ink-tertiary opacity-0 transition-[opacity,background-color] duration-[120ms] group-hover:opacity-100 hover:bg-hover hover:text-ink focus-visible:opacity-100"
                      >
                        <XIcon size={14} />
                      </button>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5 pl-10">
                      {appAccounts.map((a) => {
                        const on = mine.includes(a.id);
                        return (
                          <button
                            key={a.id}
                            aria-pressed={on}
                            onClick={() => toggle(a.id)}
                            className={`flex h-7 items-center gap-1.5 rounded-full px-3 text-x13 transition-colors duration-[120ms] ${on ? "bg-accent-soft text-ink shadow-[inset_0_0_0_1px_var(--c-accent-ring)]" : "bg-secondary text-ink-tertiary hover:text-ink-secondary"}`}
                          >
                            {on && <CheckIcon size={11} weight="bold" className="text-accent" />}
                            {a.name}
                          </button>
                        );
                      })}
                      <button
                        onClick={() => {
                          const a = addAccount(cid, app.name);
                          updateBot(bot.id, { accountIds: [...mine, a.id] });
                          toast(`${a.name} signed in`, { type: "success" });
                        }}
                        className="flex h-7 items-center gap-1 rounded-full px-2.5 text-x13 text-ink-tertiary transition-colors duration-[120ms] hover:bg-hover hover:text-ink"
                      >
                        <PlusIcon size={11} />
                        Add account
                      </button>
                    </div>
                  </div>
                );
              })}
              <button
                onClick={() => ui.set({ connectAppsOpen: true, connectForBot: bot.id })}
                className="flex h-[52px] w-full items-center gap-3 border-t-[0.5px] border-border-3 px-4 text-left text-x15 text-ink-secondary transition-colors duration-[120ms] hover:bg-hover hover:text-ink"
              >
                <span className="flex size-7 items-center justify-center rounded-[26%] bg-secondary">
                  <PlusIcon size={14} />
                </span>
                Add an app
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </Card>
      <p className="m-0 mt-2 px-3.5 text-x13 text-ink-tertiary">
        {bot.allApps
          ? `${bot.name} can use every app and account you connect, including new ones`
          : `Pick the accounts ${bot.name} may use. An app can have several, like work and personal`}
      </p>
    </Section>
  );
}

// Ways of doing things the person taught this Bot, or all of them.
function Skills({ bot }: { bot: Bot }) {
  const mine = useCollection(skills).filter((s) => !s.botId || s.botId === bot.id);
  return (
    <Section title="Skills">
      <Card>
        {mine.map((s) => (
          <div key={s.id} className="group flex items-center gap-3 border-b-[0.5px] border-border-3 pr-3 pl-4">
            <button onClick={() => ui.set({ teach: { id: s.id } })} className="flex min-w-0 flex-1 flex-col py-2.5 text-left outline-none">
              <span className="truncate text-x15 text-ink">{s.name}</span>
              <span className="truncate text-x13 text-ink-tertiary">
                {!s.botId && "All Bots"}
                {!s.botId && s.when && " · "}
                {s.when}
              </span>
            </button>
            <button
              aria-label={`Delete ${s.name}`}
              onClick={() => {
                skills.remove(s.id);
                toast("Skill deleted", { action: { label: "Undo", onClick: () => skills.add(s) } });
              }}
              className="flex size-7 items-center justify-center rounded-full text-ink-tertiary opacity-0 transition-[opacity,background-color] duration-[120ms] group-hover:opacity-100 hover:bg-hover hover:text-ink focus-visible:opacity-100"
            >
              <XIcon size={14} />
            </button>
          </div>
        ))}
        <button
          onClick={() => ui.set({ teach: {} })}
          className="flex h-[52px] w-full items-center gap-3 px-4 text-left text-x15 text-ink-secondary transition-colors duration-[120ms] hover:bg-hover hover:text-ink"
        >
          <span className="flex size-7 items-center justify-center rounded-[26%] bg-secondary">
            <PlusIcon size={14} />
          </span>
          Teach a skill
        </button>
      </Card>
    </Section>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`flex h-5 w-8 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ${on ? "justify-end bg-accent" : "justify-start bg-secondary-hover"}`}
    >
      <motion.span layout transition={{ type: "spring", stiffness: 500, damping: 32 }} className="size-4 rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.2)]" />
    </button>
  );
}

// What the Bot remembers. Each line is one fact; the Bot reads them before
// every reply.
function Memory({ bot }: { bot: Bot }) {
  const items = bot.memory ?? [];
  const add = (v: string) => {
    const t = v.trim();
    if (t) updateBot(bot.id, { memory: [...items, t] });
  };
  return (
    <Section title="Memory">
      <Card>
        <AnimatePresence initial={false}>
          {items.map((m, i) => (
            <motion.div
              key={m + i}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
              className="group flex items-start gap-3 overflow-hidden border-b-[0.5px] border-border-3 px-4 py-3"
            >
              <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-accent" />
              <span className="flex-1 text-x15 leading-[21px] text-ink">{m}</span>
              <button
                aria-label="Forget this"
                onClick={() => updateBot(bot.id, { memory: items.filter((_, j) => j !== i) })}
                className="-my-1 flex size-7 items-center justify-center rounded-full text-ink-tertiary opacity-0 transition-[opacity,background-color] duration-[120ms] group-hover:opacity-100 hover:bg-hover hover:text-ink focus-visible:opacity-100"
              >
                <XIcon size={14} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
        <input
          placeholder={`Add something ${bot.name} should remember`}
          aria-label="Add a memory"
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            const el = e.target as HTMLInputElement;
            add(el.value);
            el.value = "";
          }}
          className="h-[52px] w-full bg-transparent px-4 text-x15 text-ink outline-none placeholder:text-ink-tertiary"
        />
      </Card>
      {!items.length && (
        <p className="m-0 mt-2 px-3.5 text-x13 text-ink-tertiary">
          For example: I work in UTC-3, keep replies short, my main project is Ownbot
        </p>
      )}
    </Section>
  );
}

const COVER_BTN =
  "flex size-8 items-center justify-center rounded-full bg-black/20 text-white backdrop-blur-md transition-colors duration-[120ms] outline-none hover:bg-black/35";

function CoverButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button aria-label={label} onClick={onClick} className={COVER_BTN}>
      {children}
    </button>
  );
}

function CategoryChip({
  value,
  onChange,
}: {
  value?: string;
  onChange: (c: string) => void;
}) {
  return (
    <Menu.Root>
      <Menu.Trigger className="flex h-7 items-center gap-1 rounded-full bg-secondary px-3 text-x13 text-ink-secondary transition-colors duration-[120ms] outline-none hover:bg-secondary-hover hover:text-ink data-[popup-open]:bg-secondary-hover">
        {value ?? "Add category"}
        <CaretDownIcon size={10} weight="bold" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={4} align="start" className="z-[60]">
          <Menu.Popup className="popover flex min-w-[180px] flex-col rounded-[16px] bg-elevated p-[5px] text-x14 shadow-[var(--shadow-popover)] outline-none">
            {CATEGORIES.map((c) => (
              <Menu.Item
                key={c}
                onClick={() => onChange(c)}
                className="flex h-8 items-center justify-between rounded-[10px] px-2.5 text-ink outline-none data-[highlighted]:bg-hover"
              >
                {c}
                {value === c && (
                  <CheckIcon size={14} className="text-ink-secondary" />
                )}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

// The mascot sits in a round badge cut out of the cover; clicking it opens
// the same shape and color picker used when creating a Bot.
function AvatarButton({ bot }: { bot: Bot }) {
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label="Change avatar"
        className="group relative -mt-12 flex size-[92px] items-center justify-center rounded-full bg-elevated outline-none"
      >
        <span className="inline-flex transition-transform duration-[160ms] group-hover:scale-105 group-active:scale-95">
          <BotAvatar bot={bot} size={70} follow="always" />
        </span>
        <span className="absolute right-1 bottom-1 flex size-7 items-center justify-center rounded-full bg-elevated text-ink-secondary shadow-[0_0_0_0.5px_var(--c-border-2),0_1px_3px_rgba(0,0,0,0.12)] transition-colors group-hover:text-ink group-focus-visible:text-ink">
          <PencilSimpleIcon size={14} />
        </span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} className="z-[60]">
          <Popover.Popup className="popover w-[376px] rounded-[18px] bg-elevated p-3 shadow-[var(--shadow-popover)] outline-none">
            <AvatarPicker
              shape={bot.shape ?? 0}
              color={AVATAR_COLORS.indexOf(bot.accent)}
              onShape={(i) => updateBot(bot.id, { shape: i })}
              onColor={(i) => {
                const c = AVATAR_COLORS[i];
                updateBot(bot.id, { accent: c, accentText: textOn(c) });
              }}
            />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
