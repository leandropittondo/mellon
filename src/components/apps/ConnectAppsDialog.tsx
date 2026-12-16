import { ArrowSquareOutIcon, CheckIcon, MagnifyingGlassIcon, PlusIcon, TrashIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { botStore, ui } from "../../lib/app";
import { APP_CATEGORIES, APPS, appById, type App, type AppCategory } from "../../lib/apps";
import { ClientNeeded, connectApp, type Connection, type ConnectInput, connections, disconnectApp, giveApps, REDIRECT } from "../../lib/connections";
import { useCollection } from "../../lib/db";
import { useStore } from "../../lib/store";
import { call, isTauri } from "../../lib/tauri";
import { ScrollArea } from "../ScrollArea";
import { Field } from "../settings/panes";
import { Button } from "../ui/Button";
import { TextInput } from "../ui/Controls";
import { Dialog, DialogHeader } from "../ui/Dialog";
import { Stack } from "../ui/Stack";
import { toast } from "../ui/Toast";
import { AppTile } from "./AppTile";

const ROW =
  "flex h-[56px] w-full cursor-pointer items-center gap-3 rounded-[12px] px-3 text-left transition-colors duration-[120ms] outline-none hover:bg-hover focus-visible:shadow-[inset_0_0_0_1.5px_var(--c-accent-ring)]";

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
  const to = useStore(ui, (s) => s.connectTo);
  const [detail, setDetail] = useState<App | "custom" | null>(null);
  useEffect(() => {
    if (to) setDetail(appById(to.appId) ?? "custom");
  }, [to]);
  const all = useCollection(connections);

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
        ["Connected", matches.filter((a) => all.some((c) => c.appId === a.id))],
        ["Good to start with", matches.filter((a) => a.recommended && !all.some((c) => c.appId === a.id))],
        ["More apps", matches.filter((a) => !a.recommended && !all.some((c) => c.appId === a.id))],
      ];

  return (
      <Stack depth={detail ? 1 : 0} pageKey={detail === "custom" ? `custom ${to?.url ?? ""}` : detail ? detail.id : "list"}>
        {detail ? (
          <AppDetail
            app={detail === "custom" ? null : detail}
            botId={forBot}
            onBack={() => {
              setDetail(null);
              ui.set({ connectTo: null });
            }}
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
                    That app isn't in the list
                  </p>
                  <p className="m-0 text-x13 text-ink-tertiary">
                    If it has an MCP server, add it by its address below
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
              <section className="mt-2">
                <button onClick={() => setDetail("custom")} className={ROW}>
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-[26%] bg-secondary text-ink-secondary">
                    <PlusIcon size={16} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-x15 leading-5 text-ink">Another app</span>
                    <span className="block truncate text-x13 leading-[18px] text-ink-tertiary">Any MCP server, by its address</span>
                  </span>
                </button>
                {all
                  .filter((c) => !appById(c.appId))
                  .map((c) => (
                    <ConnectionRow key={c.id} c={c} />
                  ))}
              </section>
            </ScrollArea>
          </>
        )}
      </Stack>
  );
}

/** The connections of an app, and which of them this Bot may use. */
function useApp(appId: string, botId: string | null) {
  const mine = useCollection(connections).filter((c) => c.appId === appId);
  const bot = useStore(botStore, (s) => s.bots.find((b) => b.id === botId));
  const has = (c: Connection) => !bot || bot.allApps !== false || !!bot.accountIds?.includes(c.id);
  return { mine, bot, done: mine.some(has), signedOut: mine.some((c) => c.signedOut) };
}

function AppRow({ app, botId, onOpen }: { app: App; botId: string | null; onOpen: () => void }) {
  const { mine, bot, done, signedOut } = useApp(app.id, botId);
  const add = mine.length > 0 && !done;
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
      transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
      onClick={onOpen}
      className={ROW}
    >
      <AppTile app={app} />
      <div className="min-w-0 flex-1">
        <p className="m-0 truncate text-x15 leading-5 text-ink">{app.name}</p>
        <p className="m-0 truncate text-x13 leading-[18px] text-ink-tertiary">{app.blurb}</p>
      </div>
      <button
        onClick={(e) => {
          e.stopPropagation();
          if (!add) return onOpen();
          giveApps(bot, mine.map((c) => c.id));
          toast(`${bot!.name} can use ${app.name} now`, { type: "success" });
        }}
        className={`flex h-7 min-w-[78px] items-center justify-center gap-1 rounded-full px-3 text-x13 font-medium transition-colors duration-[120ms] ${
          signedOut ? "bg-danger/10 text-danger" : done ? "text-ink-tertiary" : "bg-secondary text-ink hover:bg-secondary-hover"
        }`}
      >
        {signedOut ? (
          "Signed out"
        ) : done ? (
          <>
            <CheckIcon size={12} weight="bold" />
            Connected
          </>
        ) : add ? (
          "Add"
        ) : (
          "Connect"
        )}
      </button>
    </motion.li>
  );
}

function AppDetail({ app, botId, onBack }: { app: App | null; botId: string | null; onBack: () => void }) {
  const { mine, bot } = useApp(app?.id ?? "custom", botId);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [another, setAnother] = useState(false);
  // What the Bot already knows, when it sent the person here.
  const [to] = useState(() => (app ? null : ui.get().connectTo));
  const [f, setF] = useState<ConnectInput>({ url: to?.url, name: to?.name });
  const [needsClient, setNeedsClient] = useState(!!to?.needsClient);
  // Leaving gives up on a sign-in that is waiting in the browser.
  const waiting = useRef(false);
  const cancel = () => {
    if (waiting.current && isTauri) call("oauth_cancel").catch(() => {});
  };
  useEffect(() => cancel, []);

  async function connect(again?: Connection) {
    setPending(true);
    setError("");
    waiting.current = true;
    try {
      const input = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v?.trim() || undefined])) as ConnectInput;
      const c = await connectApp(app, input, again);
      giveApps(bot, [c.id]);
      setF({});
      setAnother(false);
      toast(`${c.name} connected`, { type: "success", description: `${c.tools.length} ${c.tools.length === 1 ? "action" : "actions"} for ${bot?.name ?? "your Bots"}` });
      if (!app) onBack();
    } catch (e) {
      if (e instanceof ClientNeeded && !app) setNeedsClient(true);
      else setError(e instanceof Error ? e.message : String(e));
    } finally {
      waiting.current = false;
      setPending(false);
    }
  }

  const input = (k: keyof ConnectInput, label: string, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={label}>
      <TextInput autoComplete="off" spellCheck={false} value={f[k] ?? ""} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...more} />
    </Field>
  );
  const form = !mine.length || another || !app || mine.some((c) => c.signedOut && app.auth === "token");
  const ready = !app ? !!f.url?.trim() && (!needsClient || !!f.clientId?.trim() || !!f.token?.trim()) : app.auth === "token" ? !!f.token?.trim() : app.auth === "client" ? !!f.clientId?.trim() : true;
  const actions = app ? mine.flatMap((c) => c.tools).filter((t, i, all) => all.findIndex((x) => x.name === t.name) === i) : [];

  return (
    <>
      <DialogHeader title={app?.name ?? "Another app"} onBack={onBack} />
      <ScrollArea className="min-h-0 flex-1" contentClassName="px-6 pb-6">
        <div className="flex flex-col items-center pt-2 text-center">
          {app && <AppTile app={app} size={64} />}
          <p className="m-0 mt-3 max-w-[380px] text-x14 text-ink-secondary">
            {app?.blurb ?? "Paste the address of an MCP server. Connect only ones you trust: your Bots read what it answers."}
          </p>
        </div>

        {app && mine.length > 0 && (
          <div className="mt-5 flex flex-col">
            {mine.map((c) => (
              <ConnectionRow key={c.id} c={c} onAgain={pending ? undefined : () => connect(c)} again={app.auth !== "token" || ready} />
            ))}
          </div>
        )}

        {form && (
          <form
            className="mt-5 flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (ready && !pending) connect();
            }}
          >
            {app?.setup && (
              <div className="rounded-xl bg-secondary px-3.5 py-3 text-x14 leading-[20px] text-ink-secondary">
                {app.setup.steps}
                <a href={app.setup.link} target="_blank" rel="noreferrer" className="mt-1.5 flex items-center gap-1 font-medium text-accent">
                  Open {new URL(app.setup.link).host}
                  <ArrowSquareOutIcon size={13} />
                </a>
              </div>
            )}
            {!app && input("url", "Address", { placeholder: "https://example.com/mcp", autoFocus: true })}
            {(!app || another) && input("name", "Name", { placeholder: app ? `${app.name}, work` : "Optional" })}
            {app?.auth === "token" && input("token", "Access token", { type: "password" })}
            {!app && input("token", "Access token", { type: "password", placeholder: "Only if it doesn't have a sign-in page" })}
            {needsClient && (
              <p className="selectable m-0 rounded-xl bg-secondary px-3.5 py-3 text-x14 leading-[20px] text-ink-secondary">
                This service only lets in apps it has registered. Ask it for an OAuth client ID for Ownbot, with the redirect address <span className="break-all text-ink">{REDIRECT}</span>, and add it here.
              </p>
            )}
            {(app?.auth === "client" || needsClient) && input("clientId", "Client ID")}
            {(app?.auth === "client" || needsClient) && input("clientSecret", "Client secret", { type: "password", placeholder: needsClient ? "Only if it gave you one" : undefined })}
            <Button type="submit" variant="primary" size="lg" className="mx-auto mt-1 min-w-[160px]" disabled={!ready || pending}>
              {pending ? "Connecting…" : "Connect"}
            </Button>
          </form>
        )}
        {pending && (
          <p className="m-0 mt-3 text-center text-x13 text-ink-tertiary">
            {app?.auth === "token" ? "Checking the token" : "If a page opened in your browser, finish there. "}
            {app?.auth !== "token" && (
              <button onClick={cancel} className="text-ink underline">
                Cancel
              </button>
            )}
          </p>
        )}
        {error && (
          <p role="alert" className="selectable m-0 mt-3 text-center text-x14 break-words text-danger">
            {error}
          </p>
        )}
        {app && mine.length > 0 && !another && (
          <button onClick={() => setAnother(true)} className="mx-auto mt-3 flex h-8 items-center gap-1.5 rounded-full px-3 text-x13 text-ink-secondary transition-colors hover:bg-hover hover:text-ink">
            <PlusIcon size={12} />
            Add another account
          </button>
        )}

        {actions.length > 0 && (
          <section className="mt-7">
            <h3 className="m-0 px-1 pb-1.5 text-x13 font-normal text-ink-secondary">What {bot?.name ?? "your Bots"} can do</h3>
            <div className="overflow-hidden rounded-[12px] shadow-[inset_0_0_0_0.5px_var(--c-border-3)]">
              {actions.map((t, i) => (
                <div key={t.name} className={`px-4 py-2.5 ${i ? "border-t-[0.5px] border-border-3" : ""}`}>
                  <p className="m-0 text-x14 text-ink">{t.title ?? t.name.replace(/[_-]+/g, " ")}</p>
                  <p className="m-0 line-clamp-2 text-x13 text-ink-tertiary">{t.description}</p>
                </div>
              ))}
            </div>
          </section>
        )}
        <p className="m-0 mt-4 px-1 text-center text-x13 text-ink-tertiary">
          The sign-in is kept in your system Keychain. When your Bots ask first is in Settings, under Permissions.
        </p>
      </ScrollArea>
    </>
  );
}

function ConnectionRow({ c, onAgain, again = true }: { c: Connection; onAgain?: () => void; again?: boolean }) {
  return (
    <div className="flex min-h-[52px] items-center gap-3 rounded-[12px] px-3 hover:bg-hover">
      <div className="min-w-0 flex-1">
        <input
          key={c.name}
          defaultValue={c.name}
          aria-label="Name of this connection"
          onBlur={(e) => {
            const v = e.target.value.trim();
            if (v && v !== c.name && !connections.all().some((x) => x.name.toLowerCase() === v.toLowerCase() && x.id !== c.id)) connections.update(c.id, { name: v });
            else e.target.value = c.name;
          }}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          className="-mx-1 w-full rounded-[6px] bg-transparent px-1 text-x15 text-ink outline-none focus:bg-hover"
        />
        <p className={`m-0 flex items-center gap-1 text-x13 ${c.signedOut ? "text-danger" : "text-ink-tertiary"}`}>
          {c.signedOut && <WarningCircleIcon size={13} />}
          {c.signedOut ? "Signed out. Connect it again" : `${c.tools.length} actions`}
        </p>
      </div>
      {c.signedOut && onAgain && (
        <Button size="sm" disabled={!again} onClick={onAgain}>
          Connect again
        </Button>
      )}
      <button
        aria-label={`Disconnect ${c.name}`}
        title="Disconnect"
        onClick={() => {
          void disconnectApp(c.id);
          toast(`${c.name} disconnected`);
        }}
        className="flex size-8 shrink-0 items-center justify-center rounded-full text-ink-tertiary transition-colors hover:bg-hover hover:text-danger"
      >
        <TrashIcon size={15} />
      </button>
    </div>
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
