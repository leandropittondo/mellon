import { useEffect, useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import type { Attachment, Message } from "./lib/bots";
import { migrateApiKey } from "./lib/apiKey";
import { FileViewer } from "./components/chat/Attachments";
import { DropZone } from "./components/chat/DropZone";
import { QuickAsk } from "./components/tools/QuickAsk";
import { RoutineDialog } from "./components/tools/RoutineDialog";
import { ShortcutsDialog } from "./components/tools/ShortcutsDialog";
import { Onboarding } from "./components/Onboarding";
import { ComputerAsk } from "./components/tools/ComputerUse";
import { TeachTask } from "./components/tools/TeachTask";
import { ConnectAppsDialog } from "./components/apps/ConnectAppsDialog";
import { ManageBotDialog } from "./components/apps/ManageBotDialog";
import { botStore, openSettings, prefs, ui } from "./lib/app";
import { chats, lastAt, rewrite, running, updateMessage } from "./lib/chats";
import { useCollection } from "./lib/db";
import { busyElsewhere, next, send, stop, unqueue } from "./lib/runs";
import { useStore } from "./lib/store";
import { closeTab, openChat, pickBot, selectBot, toggleRail, view, walk } from "./lib/view";
import { SettingsDialog } from "./components/settings/SettingsDialog";
import { CreateBotDialog } from "./components/CreateBotDialog";
import { DeleteBotDialog } from "./components/DeleteBotDialog";
import { toast } from "./components/ui/Toast";
import { Home } from "./components/Home";
import { Header } from "./components/Header";
import { BotRail, type Activity } from "./components/BotRail";
import { Transcript } from "./components/Transcript";
import { Composer, composerEdit } from "./components/Composer";
import { DetailsPanel } from "./components/DetailsPanel";
import { ToastProvider } from "./components/ui/Toast";
import { getMascot, setMascot } from "./lib/mascot";

export default function App() {
  const allBots = useStore(botStore, (s) => s.bots);
  const hidden = useStore(botStore, (s) => s.hidden);
  const bots = allBots.filter((b) => !hidden.includes(b.id));
  const { botId: activeId, open, tabs } = useStore(view, (s) => s);
  const all = useCollection(chats);
  const busyChats = useStore(running, (s) => s.chats);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [viewing, setViewing] = useState<Attachment | null>(null);
  useEffect(() => {
    migrateApiKey();
  }, []);

  const bot = allBots.find((b) => b.id === activeId) ?? bots[0];
  const chat = all.find((c) => c.id === open[activeId]);
  const chatId = chat?.id;
  const busy = !!chatId && chatId in busyChats;
  // Replying to a message of another chat makes no sense.
  useEffect(() => setReplyTo(null), [chatId, activeId]);

  const accentPref = useStore(prefs, (s) => s.accent);
  const quickAskOpen = useStore(ui, (s) => s.quickAskOpen);
  const railOpen = useStore(prefs, (s) => s.railOpen);
  useEffect(() => {
    // "Bot color" accent: tint controls with the active bot unless it is the neutral ink bot.
    const root = document.documentElement.style;
    if (accentPref === "bot" && bot.accent.startsWith("#")) {
      root.setProperty("--c-accent", bot.accent);
      root.setProperty(
        "--c-accent-hover",
        `color-mix(in srgb, ${bot.accent} 85%, black)`,
      );
      root.setProperty(
        "--c-accent-soft",
        `color-mix(in srgb, ${bot.accent} 9%, transparent)`,
      );
      root.setProperty(
        "--c-accent-ring",
        `color-mix(in srgb, ${bot.accent} 35%, transparent)`,
      );
    } else {
      [
        "--c-accent",
        "--c-accent-hover",
        "--c-accent-soft",
        "--c-accent-ring",
      ].forEach((k) => root.removeProperty(k));
    }
  }, [accentPref, bot.accent]);

  const keys = useRef({ bots, activeId, chatId, busy, home: true });
  const stepTab = useRef((by: number) => void by);

  // Coming back to a Bot that was waiting (or to the window) answers its alert.
  useEffect(() => {
    const seen = () => {
      if (!document.hasFocus()) return;
      if (getMascot(activeId) === "alerting") setMascot(activeId, "idle");
      if (!botStore.get().unread.includes(activeId)) return;
      botStore.set((s) => ({ unread: s.unread.filter((x) => x !== activeId) }));
    };
    seen();
    window.addEventListener("focus", seen);
    return () => window.removeEventListener("focus", seen);
  }, [activeId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { bots, activeId, chatId, busy, home } = keys.current;
      const mod = e.metaKey || e.ctrlKey;
      const done = () => e.preventDefault();
      const overlay = !!document.querySelector('[role="dialog"], [role="menu"]');
      // Keys that act on the selected Bot only when you are not typing: the
      // composer is focused (or nothing is) and has been empty for a moment.
      const target = e.target as HTMLElement;
      const inComposer = !!target.closest?.(".ProseMirror");
      const idle =
        !overlay &&
        (inComposer || target === document.body || !!target.closest?.("[data-crew]")) &&
        composerEdit.empty &&
        Date.now() - composerEdit.at > 500;
      const primary = activeId === bots[0].id;
      const step = (by: number) => {
        const i = bots.findIndex((b) => b.id === activeId);
        selectBot(bots[(i + by + bots.length) % bots.length].id);
      };
      if (e.ctrlKey && !e.metaKey && !e.altKey && e.key === "Tab") {
        done();
        stepTab.current(e.shiftKey ? -1 : 1);
      } else if (e.metaKey && e.ctrlKey && e.code === "KeyS") {
        done();
        toggleRail();
      } else if (home && idle && !mod && !e.altKey && e.key === "Tab") {
        done();
        step(e.shiftKey ? -1 : 1);
        // The composer is rebuilt for the new Bot; keep typing where you were.
        setTimeout(() => window.dispatchEvent(new Event("pronto:focus-composer")), 0);
      } else if (home && idle && !mod && !e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        done();
        step(e.key === "ArrowLeft" ? -1 : 1);
        // The composer is rebuilt for the new Bot; keep typing where you were.
        setTimeout(() => window.dispatchEvent(new Event("pronto:focus-composer")), 0);
      } else if (idle && !e.repeat && ((!mod && (e.key === "Backspace" || e.key === "Delete")) || (mod && e.key === "Backspace"))) {
        done();
        if (!primary) ui.set({ deleteBotId: activeId });
        else {
          // Say why nothing happened instead of ignoring the key.
          setMascot(activeId, "blocked", 1400);
          toast(`${bots[0].name} is your main Bot and can't be deleted`);
        }
      } else if (e.altKey && !mod && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        done();
        step(e.key === "ArrowUp" ? -1 : 1);
      } else if (e.altKey && e.code === "Space" && prefs.get().summon) {
        done();
        ui.set({ quickAskOpen: true });
      } else if (e.key === "Escape" && busy && !e.defaultPrevented && !document.querySelector('[role="dialog"], [role="menu"]')) {
        // Outside the composer too, as long as nothing else is open to close.
        stop(chatId);
      } else if (!mod || e.altKey) {
        return;
      } else if (e.key === ",") {
        done();
        openSettings();
      } else if (e.key === "/") {
        done();
        ui.set({ shortcutsOpen: true });
      } else if (e.key.toLowerCase() === "n" && e.shiftKey) {
        done();
        ui.set({ createBotOpen: true });
      } else if (e.key.toLowerCase() === "n") {
        done();
        openChat(activeId, undefined);
        window.dispatchEvent(new Event("pronto:focus-composer"));
      } else if (e.key.toLowerCase() === "i" && !e.shiftKey) {
        done();
        ui.set({ manageBotId: activeId });
      } else if (e.code === "BracketLeft" || e.code === "BracketRight") {
        done();
        walk(e.code === "BracketLeft" ? -1 : 1);
      } else if (/^[1-9]$/.test(e.key) && !e.shiftKey) {
        const target = bots[Number(e.key) - 1];
        if (target) {
          done();
          selectBot(target.id);
        }
      } else if (e.key.toLowerCase() === "d" && !e.shiftKey) {
        done();
        window.dispatchEvent(new Event("pronto:dictate"));
      } else if (e.key.toLowerCase() === "l" && !e.shiftKey) {
        done();
        window.dispatchEvent(new Event("pronto:focus-composer"));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const messages = chat?.messages ?? [];
  const home = messages.length === 0;
  keys.current = { bots, activeId, chatId, busy, home };
  // A routine that never had anything to tell has an empty chat.
  const botChats = all.filter((c) => c.botId === activeId && (c.messages.length || c.id === chatId));

  // What the list of Bots shows: the last message of each Bot and when it came.
  const activity: Record<string, Activity> = Object.fromEntries(
    bots.map((b) => {
      const mine = all.filter((c) => c.botId === b.id && c.messages.length);
      const latest = mine.sort((x, y) => lastAt(x) - lastAt(y))[mine.length - 1];
      const last = latest?.messages[latest.messages.length - 1];
      return [b.id, { text: last?.content || last?.attachments?.[0]?.name, status: last?.pending ? last.status : undefined, at: latest && lastAt(latest) }];
    }),
  );
  const previews = Object.fromEntries(bots.map((b) => [b.id, activity[b.id].text]));

  const threadActions = {
    threads: botChats,
    tabs: tabs[activeId] ?? [],
    chatId,
    onOpen: (id: string) => openChat(activeId, id),
    onNew: () => openChat(activeId, undefined),
    onClose: (id: string) => closeTab(activeId, id),
    onArchive: (id: string, archived: boolean) => {
      chats.update(id, { archived });
      if (archived) closeTab(activeId, id);
    },
    onRename: (id: string, title: string) => chats.update(id, { title }),
  };
  // Control Tab and Control Shift Tab step through the tabs, the new thread last.
  stepTab.current = (by: number) => {
    const list: (string | undefined)[] = (tabs[activeId] ?? []).filter((id) => botChats.some((c) => c.id === id && !c.archived));
    if (!chatId) list.push(undefined);
    if (list.length < 2) return;
    openChat(activeId, list[(list.indexOf(chatId) + by + list.length) % list.length]);
  };

  // A reply in progress was built on the chat as it is.
  const canRewrite = () => {
    if (!messages.some((m) => m.pending)) return true;
    toast("Wait for the reply to finish, or stop it first");
    return false;
  };
  const handlers = {
    onReact: (id: string, emoji: string) =>
      chatId &&
      updateMessage(chatId, id, (m) => {
        const r = m.reactions ?? [];
        return { reactions: r.includes(emoji) ? r.filter((e) => e !== emoji) : [...r, emoji] };
      }),
    onReply: (m: Message) => setReplyTo(m),
    onEdit: (id: string, text: string) =>
      chatId && canRewrite() && rewrite(chatId, (ms) => ms.map((x) => (x.id === id ? { ...x, content: text, editedAt: Date.now() } : x))),
    onDelete: (id: string) => chatId && canRewrite() && rewrite(chatId, (ms) => ms.filter((x) => x.id !== id)),
    onOpenAttachment: setViewing,
  };
  const sendNow = (text: string, attachments: Attachment[] = []) => {
    send(activeId, text, attachments, replyTo?.id);
    setReplyTo(null);
  };

  return (
    <ToastProvider>
      <div className="flex h-full">
        <AnimatePresence initial={false}>
          {railOpen && (
            <BotRail
              bots={bots}
              activeId={activeId}
              activity={activity}
              onSelect={pickBot}
              onClose={() => prefs.set({ railOpen: false })}
            />
          )}
        </AnimatePresence>
        <main className="relative flex min-w-0 flex-1 bg-pane">
          <DropZone botId={bot.id} botName={bot.name}>
            <Header
              bot={bot}
              bots={bots}
              home={home}
              rail={railOpen}
              previews={previews}
              threads={threadActions}
              onSelect={selectBot}
              onToggleDetails={() => setDetailsOpen((o) => !o)}
            />
            <Transcript bot={bot} chatId={chatId} messages={messages} {...handlers} />
            <AnimatePresence>
              {home && <Home bot={bot} bots={bots} crew={!railOpen} onSelect={selectBot} />}
            </AnimatePresence>
            <Composer
              bot={bot}
              home={home}
              busy={busy}
              elsewhere={busyElsewhere(chatId)}
              queue={chat?.queue}
              held={!!chat?.held && !busy}
              onUnqueue={(id) => chatId && unqueue(chatId, id)}
              onContinue={() => chatId && next(chatId)}
              onSend={sendNow}
              onStop={() => stop(chatId)}
              replyTo={replyTo}
              onCancelReply={() => setReplyTo(null)}
            />
          </DropZone>
          <AnimatePresence initial={false}>
            {detailsOpen && (
              <DetailsPanel
                key="details"
                bot={bot}
                onOpenFile={setViewing}
                onClose={() => setDetailsOpen(false)}
              />
            )}
          </AnimatePresence>
        </main>
      </div>
      <FileViewer a={viewing} onClose={() => setViewing(null)} />
      <SettingsDialog />
      <ManageBotDialog />
      <ShortcutsDialog />
      <Onboarding />
      <ComputerAsk />
      <TeachTask bot={bot} />
      <RoutineDialog />
      <QuickAsk open={quickAskOpen} onOpenChange={(o) => ui.set({ quickAskOpen: o })} bot={bot} onSend={sendNow} />
      <ConnectAppsDialog />
      <CreateBotDialog onCreated={selectBot} />
      <DeleteBotDialog onDeleted={(id) => id === activeId && selectBot(bots[0].id)} />
    </ToastProvider>
  );
}
