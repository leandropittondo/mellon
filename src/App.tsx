import { useEffect, useRef, useState, useCallback } from "react";
import { AnimatePresence } from "motion/react";
import { type Attachment, type Chat, type Message } from "./lib/bots";
import { friendlyError, needsSetup, reply, type Step } from "./lib/agent";
import { isImage, loadImage, pruneImages, restoreImages, withoutImageData } from "./lib/images";
import { migrateApiKey } from "./lib/apiKey";
import { FileViewer } from "./components/chat/Attachments";
import { DropZone } from "./components/chat/DropZone";
import { VoiceChat } from "./components/chat/VoiceChat";
import { QuickAsk } from "./components/tools/QuickAsk";
import { ShortcutsDialog } from "./components/tools/ShortcutsDialog";
import { ComputerAsk } from "./components/tools/ComputerUse";
import { TeachTask } from "./components/tools/TeachTask";
import { ConnectAppsDialog } from "./components/apps/ConnectAppsDialog";
import { ManageBotDialog } from "./components/apps/ManageBotDialog";
import { botStore, openSettings, prefs, ui } from "./lib/app";
import { useStore } from "./lib/store";
import { initialBotFromUrl } from "./lib/windows";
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
import { getMascot, setMascot, useMascotWhile } from "./lib/mascot";

export default function App() {
  const allBots = useStore(botStore, (s) => s.bots);
  const hidden = useStore(botStore, (s) => s.hidden);
  const bots = allBots.filter((b) => !hidden.includes(b.id));
  const [activeId, setActiveId] = useState(() => {
    const id = initialBotFromUrl();
    return id && allBots.some((b) => b.id === id) ? id : bots[0].id;
  });
  // Every Bot keeps a list of chats; `open` says which one each Bot shows. A Bot
  // with no open chat shows the home screen, and sending starts a new chat.
  useEffect(() => {
    migrateApiKey();
  }, []);
  const [chats, setChats] = useState<Chat[]>(loadChats);
  const chatsRef = useRef(chats);
  chatsRef.current = chats;
  // Saved when no reply is streaming, not on every token.
  const streaming = chats.some((c) => c.messages.some((m) => m.pending));
  useEffect(() => {
    if (streaming) return;
    saveChats(chats);
    pruneImages(chats).catch(() => {});
  }, [chats, streaming]);
  useEffect(() => {
    restoreImages(chatsRef.current).then((restore) => setChats(restore));
  }, []);
  const [open, setOpen] = useState<Record<string, string | undefined>>({});
  // Each Bot's threads open as tabs. Closing a tab keeps the thread.
  const [tabs, setTabs] = useState<Record<string, string[]>>({});
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [viewing, setViewing] = useState<Attachment | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const endVoice = useCallback(() => setVoiceOpen(false), []);
  useMascotWhile(activeId, "listening", voiceOpen);
  const abortRef = useRef<AbortController | null>(null);

  const bot = allBots.find((b) => b.id === activeId) ?? bots[0];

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

  // Bots visited, for Command [ and Command ].
  const trail = useRef({ ids: [activeId], at: 0 });
  const select = useCallback((id: string) => {
    const t = trail.current;
    if (t.ids[t.at] !== id) {
      t.ids = [...t.ids.slice(0, t.at + 1), id].slice(-50);
      t.at = t.ids.length - 1;
    }
    setActiveId(id);
  }, []);
  const keys = useRef({ bots, activeId, busy, home: true });
  const stepTab = useRef((by: number) => void by);

  // Coming back to a Bot that was waiting (or to the window) answers its alert.
  useEffect(() => {
    const seen = () => {
      if (!document.hasFocus() || getMascot(activeId) !== "alerting") return;
      setMascot(activeId, "idle");
      botStore.set((s) => ({ unread: s.unread.filter((x) => x !== activeId) }));
    };
    seen();
    window.addEventListener("focus", seen);
    return () => window.removeEventListener("focus", seen);
  }, [activeId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { bots, activeId, busy, home } = keys.current;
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
        select(bots[(i + by + bots.length) % bots.length].id);
      };
      const walk = (by: number) => {
        const t = trail.current;
        const next = t.at + by;
        if (next < 0 || next >= t.ids.length) return;
        t.at = next;
        if (bots.some((b) => b.id === t.ids[next])) setActiveId(t.ids[next]);
      };
      if (e.ctrlKey && !e.metaKey && !e.altKey && e.key === "Tab") {
        done();
        stepTab.current(e.shiftKey ? -1 : 1);
      } else if (e.metaKey && e.ctrlKey && e.code === "KeyS") {
        done();
        prefs.set((p) => ({ railOpen: !p.railOpen }));
      } else if (home && idle && !mod && !e.altKey && e.key === "Tab") {
        done();
        step(e.shiftKey ? -1 : 1);
        // The composer is rebuilt for the new Bot; keep typing where you were.
        setTimeout(() => window.dispatchEvent(new Event("ownbot:focus-composer")), 0);
      } else if (home && idle && !mod && !e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        done();
        step(e.key === "ArrowLeft" ? -1 : 1);
        // The composer is rebuilt for the new Bot; keep typing where you were.
        setTimeout(() => window.dispatchEvent(new Event("ownbot:focus-composer")), 0);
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
        abortRef.current?.abort();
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
        newChat();
        window.dispatchEvent(new Event("ownbot:focus-composer"));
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
          select(target.id);
        }
      } else if (e.key.toLowerCase() === "d" && !e.shiftKey) {
        done();
        window.dispatchEvent(new Event("ownbot:dictate"));
      } else if (e.key.toLowerCase() === "l" && !e.shiftKey) {
        done();
        window.dispatchEvent(new Event("ownbot:focus-composer"));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [select]);
  const chatId = open[activeId];
  const messages = chats.find((c) => c.id === chatId)?.messages ?? [];
  const home = messages.length === 0;
  keys.current = { bots, activeId, busy, home };
  const botChats = chats.filter((c) => c.botId === activeId);
  // A Bot's preview is the last line of its most recent chat.
  const previews = Object.fromEntries(
    bots.map((b) => {
      const mine = chats.filter((c) => c.botId === b.id);
      const msgs = mine[mine.length - 1]?.messages ?? [];
      const last = msgs[msgs.length - 1];
      return [b.id, last?.content];
    }),
  );

  // What the list of Bots shows: the last message of each Bot and when it came.
  const activity: Record<string, Activity> = Object.fromEntries(
    bots.map((b) => {
      const mine = chats.filter((c) => c.botId === b.id);
      const chat = mine[mine.length - 1];
      const last = chat?.messages[chat.messages.length - 1];
      return [b.id, { text: last?.content, status: last?.pending ? last.status : undefined, at: last?.at ?? chat?.createdAt }];
    }),
  );

  // From the list, a Bot opens where you left it: its open chat, else its latest.
  const pick = (id: string) => {
    select(id);
    if (!open[id]) {
      const mine = chats.filter((c) => c.botId === id && !c.archived);
      const open_ = tabs[id] ?? [];
      const last = open_[open_.length - 1] ?? mine[mine.length - 1]?.id;
      if (last) openThread(id, last);
    }
  };

  function update(id: string | undefined, fn: (m: Message[]) => Message[]) {
    if (!id) return;
    setChats((cs) => cs.map((c) => (c.id === id ? { ...c, messages: fn(c.messages) } : c)));
  }

  const newChat = useCallback(() => {
    setOpen((o) => ({ ...o, [keys.current.activeId]: undefined }));
    setReplyTo(null);
  }, []);
  const addTab = (botId: string, id: string) =>
    setTabs((t) => ({ ...t, [botId]: (t[botId] ?? []).includes(id) ? t[botId] : [...(t[botId] ?? []), id] }));
  function openThread(botId: string, id: string) {
    setOpen((o) => ({ ...o, [botId]: id }));
    addTab(botId, id);
    setChats((cs) => cs.map((c) => (c.id === id && c.archived ? { ...c, archived: false } : c)));
  }
  // Closing the tab on screen moves to its neighbour, or to a new thread.
  function closeTab(id: string) {
    const list = tabs[activeId] ?? [];
    const rest = list.filter((x) => x !== id);
    setTabs((t) => ({ ...t, [activeId]: rest }));
    if (open[activeId] === id) {
      const i = list.indexOf(id);
      setOpen((o) => ({ ...o, [activeId]: rest[Math.min(i, rest.length - 1)] }));
    }
  }
  const threadActions = {
    threads: botChats,
    tabs: tabs[activeId] ?? [],
    chatId,
    onOpen: (id: string) => openThread(activeId, id),
    onNew: () => newChat(),
    onClose: closeTab,
    onArchive: (id: string, archived: boolean) => {
      setChats((cs) => cs.map((c) => (c.id === id ? { ...c, archived } : c)));
      if (archived) closeTab(id);
    },
    onRename: (id: string, title: string) =>
      setChats((cs) => cs.map((c) => (c.id === id ? { ...c, title } : c))),
  };
  // Control Tab and Control Shift Tab step through the tabs, the new thread last.
  stepTab.current = (by: number) => {
    const list: (string | undefined)[] = (tabs[activeId] ?? []).filter((id) => botChats.some((c) => c.id === id && !c.archived));
    if (!chatId) list.push(undefined);
    if (list.length < 2) return;
    const next = list[(list.indexOf(chatId) + by + list.length) % list.length];
    setOpen((o) => ({ ...o, [activeId]: next }));
  };

  const handlers = {
    onReact: (id: string, emoji: string) =>
      update(chatId, (ms) =>
        ms.map((x) => {
          if (x.id !== id) return x;
          const r = x.reactions ?? [];
          return {
            ...x,
            reactions: r.includes(emoji)
              ? r.filter((e) => e !== emoji)
              : [...r, emoji],
          };
        }),
      ),
    onReply: (m: Message) => setReplyTo(m),
    // An edit or a delete rewrites the past, so the chat goes back to plain text
    // and the model's stored turns (reasoning, tool calls) are dropped.
    onEdit: (id: string, text: string) =>
      update(chatId, (ms) =>
        ms.map((x) =>
          x.id === id
            ? { ...x, content: text, editedAt: Date.now(), turns: undefined, session: undefined }
            : { ...x, turns: undefined, session: undefined },
        ),
      ),
    onDelete: (id: string) =>
      update(chatId, (ms) => ms.filter((x) => x.id !== id).map((x) => ({ ...x, turns: undefined, session: undefined }))),
    onOpenAttachment: setViewing,
  };

  async function send(text: string, attachments: Attachment[] = []) {
    window.dispatchEvent(new Event("ownbot:cheer"));
    const botId = activeId;
    const replyId = crypto.randomUUID();
    const quoted = replyTo?.id;
    setReplyTo(null);
    // The first message of a new chat creates it, titled after that message.
    let id = open[botId];
    if (!id) {
      id = crypto.randomUUID();
      const chat: Chat = { id, botId, title: text.slice(0, 60) || "New chat", createdAt: Date.now(), messages: [] };
      setChats((cs) => [...cs, chat]);
      setOpen((o) => ({ ...o, [botId]: chat.id }));
      addTab(botId, chat.id);
    }
    // Saved right away, so the image stays in the chat even if the reply fails.
    attachments.filter(isImage).forEach(loadImage);
    const userMsg: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: text,
      attachments,
      replyTo: quoted,
      at: Date.now(),
    };
    const prior = chatsRef.current.find((c) => c.id === id)?.messages ?? [];
    update(id, (m) => [
      ...m,
      userMsg,
      { id: replyId, role: "assistant", content: "", pending: true, at: Date.now() },
    ]);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusy(true);
    const chatId = id;
    const patch = (p: Partial<Message> | ((x: Message) => Partial<Message>)) =>
      update(chatId, (m) =>
        m.map((x) => (x.id === replyId ? { ...x, ...(typeof p === "function" ? p(x) : p) } : x)),
      );
    // The message leaves first; the Bot starts thinking once it has it.
    setMascot(botId, "sending");
    const sent = window.setTimeout(() => setMascot(botId, "thinking"), 450);
    // "Thinking…" and "Writing…" wait a moment, so quick replies don't flash them.
    let generic: number | undefined;
    const onStep = (step: Step) => {
      clearTimeout(generic);
      if (step.kind === "thinking" || step.kind === "writing") {
        generic = window.setTimeout(() => patch({ status: step.text }), 700);
        return;
      }
      if (step.kind === "narrating") {
        patch({ status: step.text });
        return;
      }
      clearTimeout(sent);
      setMascot(botId, step.kind === "searching" ? "searching" : "writing");
      patch({ status: step.text });
    };
    let outcome: "finished" | "failed" | "idle" = "finished";
    // The reply shows up whole, once it is done; until then the status line says
    // what the Bot is doing.
    let written = "";
    try {
      const { turns, prompt, refused, note, session } = await reply({
        botId,
        messages: [...prior, userMsg],
        signal: ctrl.signal,
        stop: () => ctrl.abort(),
        onStep,
        onText: (delta) => {
          clearTimeout(sent);
          // Inside a code block the Bot is writing something out, not talking.
          written += delta;
          const inCode = (written.match(/```/g)?.length ?? 0) % 2 === 1;
          const doing = inCode ? "writing" : "streaming";
          if (getMascot(botId) !== doing) setMascot(botId, doing);
        },
      });
      if (refused) {
        outcome = "failed";
        written ||= "I can't help with that one.";
        patch({ failed: true });
      } else {
        patch({ turns, prompt, session });
        // The note joins the conversation only once a reply was built on it.
        if (note) update(chatId, (m) => m.map((x) => (x.id === userMsg.id ? { ...x, note } : x)));
      }
    } catch (e) {
      // Stopping is not a failure: the Bot just goes back to idle.
      if (ctrl.signal.aborted) outcome = "idle";
      else {
        outcome = "failed";
        const why = friendlyError(e);
        written = written ? `${written}\n\n_${why}_` : why;
        patch({ failed: true });
        if (needsSetup(e))
          toast("Set up replies in Settings", {
            action: { label: "Open Settings", onClick: () => openSettings("bot") },
          });
      }
    } finally {
      clearTimeout(sent);
      clearTimeout(generic);
      // A reply that lands while you are elsewhere waits for you: unread dot and an alert.
      const away = botId !== keys.current.activeId || !document.hasFocus();
      if (outcome === "finished" && away) {
        botStore.set((s) => ({ unread: s.unread.includes(botId) ? s.unread : [...s.unread, botId] }));
        setMascot(botId, "alerting");
      } else setMascot(botId, outcome);
      patch((x) => ({
        pending: false,
        status: undefined,
        content: written || "Stopped.",
        failed: x.failed || !written || undefined,
      }));
      setBusy(false);
    }
  }

  return (
    <ToastProvider>
      <div className="flex h-full">
        <AnimatePresence initial={false}>
          {railOpen && (
            <BotRail
              bots={bots}
              activeId={activeId}
              activity={activity}
              onSelect={pick}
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
              onSelect={select}
              onToggleDetails={() => setDetailsOpen((o) => !o)}
            >
              <VoiceChat open={voiceOpen} bot={bot} onEnd={endVoice} />
            </Header>
            <Transcript bot={bot} messages={messages} {...handlers} />
            <AnimatePresence>
              {home && <Home bot={bot} bots={bots} crew={!railOpen} onSelect={select} />}
            </AnimatePresence>
            <Composer
              bot={bot}
              home={home}
              busy={busy}
              onSend={send}
              onStop={() => abortRef.current?.abort()}
              replyTo={replyTo}
              onCancelReply={() => setReplyTo(null)}
              onVoice={() => setVoiceOpen(true)}
            />
          </DropZone>
          <AnimatePresence initial={false}>
            {detailsOpen && (
              <DetailsPanel
                key="details"
                bot={bot}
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
      <ComputerAsk />
      <TeachTask botName={bot.name} />
      <QuickAsk open={quickAskOpen} onOpenChange={(o) => ui.set({ quickAskOpen: o })} bot={bot} onSend={(t, a) => send(t, a)} />
      <ConnectAppsDialog />
      <CreateBotDialog onCreated={select} />
      <DeleteBotDialog onDeleted={(id) => {
        setChats((cs) => cs.filter((c) => c.botId !== id));
        if (id === activeId) select(bots[0].id);
      }} />
    </ToastProvider>
  );
}

const CHATS_KEY = "ownbot:chats";

function loadChats(): Chat[] {
  try {
    const saved = JSON.parse(localStorage.getItem(CHATS_KEY) ?? "[]") as Chat[];
    // A reply cut off by a quit is kept as far as it got.
    return saved.map((c) => ({
      ...c,
      messages: c.messages
        .filter((m) => !(m.pending && !m.content))
        .map((m) => (m.pending ? { ...m, pending: false, status: undefined, turns: undefined } : m)),
    }));
  } catch {
    return [];
  }
}

function saveChats(chats: Chat[]) {
  try {
    localStorage.setItem(CHATS_KEY, JSON.stringify(withoutImageData(chats)));
  } catch {
    // Storage full: keep working, the chats just won't survive a restart.
  }
}
