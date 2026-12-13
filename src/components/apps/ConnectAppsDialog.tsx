import {
  CaretRightIcon,
  CheckIcon,
  MagnifyingGlassIcon,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { addAccount, botStore, ui, updateBot } from "../../lib/app";
import {
  APP_CATEGORIES,
  APPS,
  type App,
  type AppCategory,
} from "../../lib/apps";
import { useStore } from "../../lib/store";
import { ScrollArea } from "../ScrollArea";
import { Button } from "../ui/Button";
import { Dialog, DialogHeader } from "../ui/Dialog";
import { Stack } from "../ui/Stack";
import { toast } from "../ui/Toast";
import { AppTile } from "./AppTile";

// The account-level window, opened from the header. For one Bot the same
// panel opens inside its settings instead (see ManageBotDialog).
export function ConnectAppsDialog() {
  const open = useStore(ui, (s) => s.connectAppsOpen && !s.connectForBot);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => ui.set({ connectAppsOpen: o })}
      size="lg"
      className="h-[min(640px,100vh-32px)]"
    >
      <ConnectAppsPanel botId={null} />
    </Dialog>
  );
}

/** Search, browse and connect apps, for the account or for one Bot. */
export function ConnectAppsPanel({ botId: forBot, onBack }: { botId: string | null; onBack?: () => void }) {
  const bot = useStore(botStore, (s) => s.bots.find((b) => b.id === forBot));
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<AppCategory | null>(null);
  const [detail, setDetail] = useState<App | null>(null);

  const q = query.trim().toLowerCase();
  const matches = APPS.filter(
    (a) =>
      (!category || a.category === category) &&
      (!q ||
        a.name.toLowerCase().includes(q) ||
        a.blurb.toLowerCase().includes(q)),
  );
  const filtering = !!q || !!category;
  const groups: [string, App[]][] = filtering
    ? [["Results", matches]]
    : [
        ["Recommended for you", matches.filter((a) => a.recommended)],
        ["This Mac", matches.filter((a) => a.local)],
        ["More apps", matches.filter((a) => !a.recommended && !a.local)],
      ];

  return (
      <Stack depth={detail ? 1 : 0} pageKey={detail ? detail.id : "list"}>
        {detail ? (
          <AppDetail
            app={detail}
            botId={forBot}
            onBack={() => setDetail(null)}
          />
        ) : (
          <>
            <DialogHeader
              title={bot ? `Connect apps to ${bot.name}` : "Connect apps"}
              onBack={onBack}
              onClose={!onBack}
            />
            <div className="px-4">
              <label className="flex h-9 items-center gap-2 rounded-[10px] bg-secondary px-3 text-ink-tertiary focus-within:shadow-[0_0_0_0.5px_var(--c-border-1),0_0_0_3px_var(--c-hover)]">
                <MagnifyingGlassIcon size={16} />
                <input
                  autoFocus={!query}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search apps"
                  className="h-full flex-1 bg-transparent text-x15 text-ink outline-none placeholder:text-ink-quaternary"
                />
              </label>
              <div className="-mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
                <Chip active={!category} onClick={() => setCategory(null)}>
                  All
                </Chip>
                {APP_CATEGORIES.map((c) => (
                  <Chip
                    key={c}
                    active={category === c}
                    onClick={() => setCategory(category === c ? null : c)}
                  >
                    {c}
                  </Chip>
                ))}
              </div>
            </div>
            <ScrollArea
              className="mt-2 min-h-0 flex-1"
              contentClassName="px-2 pb-3"
            >
              {matches.length === 0 && (
                <div className="flex h-40 flex-col items-center justify-center gap-1 text-center">
                  <p className="m-0 text-x15 font-medium text-ink">
                    Ownbot couldn't find that app
                  </p>
                  <p className="m-0 text-x13 text-ink-tertiary">
                    Try another name or category
                  </p>
                </div>
              )}
              {groups
                .filter(([, apps]) => apps.length)
                .map(([title, apps]) => (
                  <section key={title} className="mt-2">
                    <h3 className="m-0 px-3.5 pt-2 pb-1.5 text-x13 font-normal text-ink-secondary">
                      {title}
                    </h3>
                    <motion.ul
                      layout
                      className="m-0 flex list-none flex-col p-0"
                    >
                      <AnimatePresence initial={false}>
                        {apps.map((a) => (
                          <AppRow
                            key={a.id}
                            app={a}
                            botId={forBot}
                            onOpen={() => setDetail(a)}
                          />
                        ))}
                      </AnimatePresence>
                    </motion.ul>
                  </section>
                ))}
            </ScrollArea>
          </>
        )}
      </Stack>
  );
}

function useConnect(app: App, botId: string | null) {
  const connected = useStore(botStore, (s) => s.connected.includes(app.id));
  const bot = useStore(botStore, (s) => s.bots.find((b) => b.id === botId));
  const [pending, setPending] = useState(false);
  const done = bot ? !!bot.connectors?.includes(app.id) : connected;
  const label = done
    ? bot
      ? "Added"
      : "Connected"
    : pending
      ? "Connecting…"
      : bot && connected
        ? "Add"
        : "Connect";

  function connect() {
    if (done || pending) return;
    setPending(true);
    setTimeout(() => {
      // The first connection signs in an account; adding to a Bot reuses it.
      const accounts = botStore.get().accounts.filter((x) => x.appId === app.id);
      const account = accounts[0] ?? addAccount(app.id, app.name);
      if (bot)
        updateBot(bot.id, {
          connectors: [...(bot.connectors ?? []), app.id],
          accountIds: [...(bot.accountIds ?? []), account.id],
        });
      setPending(false);
      toast(
        bot ? `${app.name} added to ${bot.name}` : `${app.name} connected`,
        { type: "success" },
      );
    }, 700);
  }

  function disconnect() {
    botStore.set((s) => ({
      connected: s.connected.filter((x) => x !== app.id),
      accounts: s.accounts.filter((x) => x.appId !== app.id),
      bots: s.bots.map((b) => ({
        ...b,
        connectors: b.connectors?.filter((x) => x !== app.id),
      })),
    }));
    toast(`${app.name} disconnected`);
  }

  return { done, pending, label, connect, disconnect, connected, bot };
}

function AppRow({
  app,
  botId,
  onOpen,
}: {
  app: App;
  botId: string | null;
  onOpen: () => void;
}) {
  const { done, label, connect } = useConnect(app, botId);
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
      transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
      onClick={onOpen}
      className="flex h-[56px] cursor-pointer items-center gap-3 rounded-[12px] px-3 transition-colors duration-[120ms] hover:bg-hover"
    >
      <AppTile app={app} />
      <div className="min-w-0 flex-1">
        <p className="m-0 truncate text-x15 leading-5 text-ink">{app.name}</p>
        <p className="m-0 truncate text-x13 leading-[18px] text-ink-tertiary">
          {app.blurb}
        </p>
      </div>
      <button
        onClick={(e) => {
          e.stopPropagation();
          connect();
        }}
        disabled={done}
        className={`flex h-7 min-w-[78px] items-center justify-center gap-1 rounded-full px-3 text-x13 font-medium transition-colors duration-[120ms] ${
          done
            ? "text-ink-tertiary"
            : "bg-secondary text-ink hover:bg-secondary-hover"
        }`}
      >
        {done && <CheckIcon size={12} weight="bold" className="chip-pop" />}
        {label}
      </button>
    </motion.li>
  );
}

const PERMISSIONS: [string, string][] = [
  ["Read", "Search and read your data"],
  ["Make changes", "Asks before every change"],
];

function AppDetail({
  app,
  botId,
  onBack,
}: {
  app: App;
  botId: string | null;
  onBack: () => void;
}) {
  const { done, pending, label, connect, disconnect, connected, bot } =
    useConnect(app, botId);
  return (
    <>
      <DialogHeader title={app.name} onBack={onBack} />
      <ScrollArea className="min-h-0 flex-1" contentClassName="px-6 pb-6">
        <div className="flex flex-col items-center pt-2 text-center">
          <AppTile app={app} size={64} />
          <p className="m-0 mt-3 text-x17 font-medium text-ink">{app.name}</p>
          <p className="m-0 mt-1 text-x14 text-ink-secondary">{app.blurb}</p>
          <span className="mt-2 rounded-full bg-secondary px-2.5 py-0.5 text-x13 text-ink-secondary">
            {app.local ? "This Mac" : app.category}
          </span>
          <Button
            variant="primary"
            size="lg"
            className="mt-5 min-w-[160px]"
            disabled={done || pending}
            onClick={connect}
          >
            {done && <CheckIcon size={14} weight="bold" />}
            {label}
          </Button>
        </div>
        <section className="mt-7">
          <h3 className="m-0 px-1 pb-1.5 text-x13 font-normal text-ink-secondary">
            What {bot?.name ?? "your Bots"} can do
          </h3>
          <div className="overflow-hidden rounded-[12px] shadow-[inset_0_0_0_0.5px_var(--c-border-3)]">
            {PERMISSIONS.map(([t, d], i) => (
              <div
                key={t}
                className={`flex items-center gap-3 px-4 py-3 ${i ? "border-t-[0.5px] border-border-3" : ""}`}
              >
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-x15 text-ink">{t}</p>
                  <p className="m-0 text-x13 text-ink-tertiary">{d}</p>
                </div>
                <CaretRightIcon size={12} className="text-ink-quaternary" />
              </div>
            ))}
          </div>
          <p className="m-0 mt-2 px-1 text-x13 text-ink-tertiary">
            Ownbot always asks before making changes. Disconnect at any time.
          </p>
        </section>
        {connected && (
          <button
            onClick={disconnect}
            className="mt-6 h-9 w-full rounded-full text-x14 text-danger transition-colors duration-[120ms] hover:bg-hover"
          >
            Disconnect
          </button>
        )}
      </ScrollArea>
    </>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`h-7 shrink-0 rounded-full px-3 text-x13 transition-colors duration-[120ms] ${
        active
          ? "bg-ink text-on-ink"
          : "bg-secondary text-ink-secondary hover:bg-secondary-hover hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}
