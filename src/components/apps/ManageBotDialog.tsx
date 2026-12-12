import { Menu } from "@base-ui/react/menu";
import {
  CaretDownIcon,
  CheckIcon,
  LockSimpleIcon,
  PlusIcon,
  ShareNetworkIcon,
  XIcon,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { botStore, ui, updateBot } from "../../lib/app";
import { appById } from "../../lib/apps";
import { useStore } from "../../lib/store";
import { BotAvatar } from "../BotAvatar";
import { Card, Section } from "../settings/parts";
import { Dialog } from "../ui/Dialog";
import { toast } from "../ui/Toast";
import { AppTile } from "./AppTile";
import { ConnectAppsDialog } from "./ConnectAppsDialog";

const CATEGORIES = [
  "Personal",
  "Work",
  "Research",
  "Writing",
  "Finance",
  "Engineering",
];
const MAX_DESCRIPTION = 80;

export function ManageBotDialog() {
  const id = useStore(ui, (s) => s.manageBotId);
  const bot = useStore(botStore, (s) => s.bots.find((b) => b.id === id));
  const coverColor = bot?.accent.startsWith("#") ? bot.accent : "var(--c-ink)";

  return (
    <Dialog
      open={!!bot}
      onOpenChange={(o) => !o && ui.set({ manageBotId: null })}
      size="lg"
      className="max-h-[min(720px,100vh-32px)]"
    >
      {bot && (
        <div className="flex min-h-0 flex-col overflow-y-auto pb-4">
          <div
            className="relative h-[132px] shrink-0"
            style={{
              background: `radial-gradient(120% 140% at 15% 0%, color-mix(in srgb, ${coverColor} 55%, white), ${coverColor} 70%)`,
            }}
          >
            <div className="absolute top-2.5 right-2.5 flex gap-1.5">
              <CoverButton
                label="Share"
                onClick={() => {
                  navigator.clipboard?.writeText(`semibot://bot/${bot.id}`);
                  toast("Link copied", {
                    description: "Only people you invite can open it",
                  });
                }}
              >
                <ShareNetworkIcon size={16} />
              </CoverButton>
              <CoverButton label="Close" onClick={() => ui.set({ manageBotId: null })}>
                <XIcon size={16} />
              </CoverButton>
            </div>
          </div>

          <div className="px-6">
            <div className="relative -mt-10 inline-flex [filter:drop-shadow(3px_0_0_var(--c-elevated))_drop-shadow(-3px_0_0_var(--c-elevated))_drop-shadow(0_3px_0_var(--c-elevated))_drop-shadow(0_-3px_0_var(--c-elevated))]">
              <BotAvatar bot={bot} size={72} follow="always" />
            </div>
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
            <input
              key={bot.id + "desc"}
              defaultValue={bot.description ?? ""}
              maxLength={MAX_DESCRIPTION}
              placeholder="Add a one-line description"
              aria-label="Bot description"
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v !== (bot.description ?? "")) {
                  updateBot(bot.id, { description: v });
                  toast("Description saved");
                }
              }}
              onKeyDown={(e) =>
                e.key === "Enter" && (e.target as HTMLInputElement).blur()
              }
              className="-mx-2 block w-[calc(100%+16px)] rounded-[10px] bg-transparent px-2 py-1 text-x15 text-ink-secondary transition-colors outline-none placeholder:text-ink-quaternary hover:bg-hover focus:bg-hover"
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

          <div className="mt-6 px-2">
            <Section title="Connectors">
              <Card>
                <AnimatePresence initial={false}>
                  {(bot.connectors ?? []).map((cid) => {
                    const app = appById(cid);
                    if (!app) return null;
                    return (
                      <motion.div
                        key={cid}
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 52, opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
                        className="group flex items-center gap-3 overflow-hidden px-4"
                      >
                        <AppTile app={app} size={28} />
                        <span className="flex-1 truncate text-x15 text-ink">
                          {app.name}
                        </span>
                        <button
                          aria-label={`Remove ${app.name}`}
                          onClick={() =>
                            updateBot(bot.id, {
                              connectors: bot.connectors!.filter(
                                (x) => x !== cid,
                              ),
                            })
                          }
                          className="flex size-7 items-center justify-center rounded-full text-ink-tertiary opacity-0 transition-[opacity,background-color] duration-[120ms] group-hover:opacity-100 hover:bg-hover hover:text-ink focus-visible:opacity-100"
                        >
                          <XIcon size={14} />
                        </button>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
                <button
                  onClick={() =>
                    ui.set({ connectAppsOpen: true, connectForBot: bot.id })
                  }
                  className="flex h-[52px] w-full items-center gap-3 px-4 text-left text-x15 text-ink-secondary transition-colors duration-[120ms] hover:bg-hover hover:text-ink"
                >
                  <span className="flex size-7 items-center justify-center rounded-[26%] bg-secondary">
                    <PlusIcon size={14} />
                  </span>
                  Add connector
                </button>
              </Card>
              {!bot.connectors?.length && (
                <p className="m-0 mt-2 px-3.5 text-x13 text-ink-tertiary">
                  Apps you connect to {bot.name} show up here
                </p>
              )}
            </Section>
          </div>
        </div>
      )}
      <ConnectAppsDialog nested />
    </Dialog>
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
