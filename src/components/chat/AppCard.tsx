import { useEffect, useRef, useState } from "react";
import { botStore, ui } from "../../lib/app";
import { appById } from "../../lib/apps";
import type { AppCard as Card } from "../../lib/bots";
import { ClientNeeded, connectApp, type Connection, connections, giveApps, sameAddress } from "../../lib/connections";
import { useCollection } from "../../lib/db";
import { useStore } from "../../lib/store";
import { call, isTauri } from "../../lib/tauri";
import { AppTile } from "../apps/AppTile";
import { Button } from "../ui/Button";
import { toast } from "../ui/Toast";

/** An app the Bot connected, or tried to, in this reply. It shows how the
 * connection is now, not how it was then. */
export function AppCard({ card, botId }: { card: Card; botId: string }) {
  const app = card.appId ? appById(card.appId) : undefined;
  const mine = useCollection(connections).filter((c) => sameAddress(c.url, card.url));
  const bot = useStore(botStore, (s) => s.bots.find((b) => b.id === botId));
  const [pending, setPending] = useState(false);
  // Leaving gives up on a sign-in that is waiting in the browser.
  const waiting = useRef(false);
  useEffect(
    () => () => {
      if (waiting.current && isTauri) call("oauth_cancel").catch(() => {});
    },
    [],
  );

  const live = mine.filter((c) => !c.signedOut);
  const out = mine.find((c) => c.signedOut);
  const name = app?.name ?? card.name;

  const openForm = (needsClient?: boolean) =>
    ui.set({ connectAppsOpen: true, connectForBot: null, connectTo: app ? { appId: app.id } : { appId: "custom", url: card.url, name: card.name, needsClient } });

  async function connect(again?: Connection) {
    // A token or a client ID is typed in Connect apps, never here.
    if (app && app.auth !== "oauth") return openForm();
    setPending(true);
    waiting.current = true;
    try {
      const c = await connectApp(app ?? null, { url: card.url, name: card.name }, again);
      giveApps(bot, [c.id]);
      toast(`${c.name} connected`, { type: "success" });
    } catch (e) {
      if (e instanceof ClientNeeded) openForm(true);
      else toast(`${name} didn't connect`, { type: "error", description: e instanceof Error ? e.message : String(e) });
    } finally {
      waiting.current = false;
      setPending(false);
    }
  }

  return (
    <div className="mb-3 flex w-[min(560px,100%)] items-center gap-3 rounded-2xl bg-elevated p-3 shadow-[0_0_0_0.5px_var(--c-border-2)]">
      <AppTile app={{ id: app?.id, name, color: app?.color ?? "#2b2b2b" }} size={40} />
      <div className="min-w-0 flex-1">
        <p className="m-0 truncate text-x15 leading-5 font-medium text-ink">{name}</p>
        <p className={`m-0 truncate text-x13 leading-[18px] ${!live.length && out ? "text-danger" : "text-ink-tertiary"}`}>
          {pending
            ? "Finish in your browser"
            : live.length
              ? `Connected · ${live.length} ${live.length === 1 ? "account" : "accounts"}`
              : out
                ? "Signed out"
                : "Not connected"}
        </p>
      </div>
      {live.length > 0 ? (
        <>
          <button
            disabled={pending}
            onClick={() => connect()}
            className="h-8 shrink-0 rounded-full px-2.5 text-x14 text-ink-secondary transition-colors duration-[120ms] outline-none hover:text-ink focus-visible:shadow-[0_0_0_2px_var(--c-accent-ring)] disabled:text-ink-quaternary"
          >
            Add account
          </button>
          <Button className="shrink-0" onClick={() => ui.set({ connectAppsOpen: true, connectForBot: null, connectTo: app ? { appId: app.id } : null })}>
            Manage
          </Button>
        </>
      ) : (
        <Button className="shrink-0" variant="primary" disabled={pending} onClick={() => connect(out)}>
          {out ? "Connect again" : "Connect"}
        </Button>
      )}
    </div>
  );
}
