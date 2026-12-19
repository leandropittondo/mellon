import { toast } from "../components/ui/Toast";
import { friendlyError, needsSetup, reply, type Step } from "./agent";
import { botStore, openSettings } from "./app";
import { unattended } from "./approvals";
import type { Attachment, Message, QueuedMessage } from "./bots";
import { preview } from "./bots";
import { chats, isRunning, running, updateMessage, updateQueue } from "./chats";
import { notify } from "./desktop";
import { keepAttachment } from "./images";
import { getMascot, setMascot } from "./mascot";
import { open as questions } from "./questions";
import { addTab, isOnScreen, openChat, view } from "./view";

// Sends messages and runs the replies. Each chat has one reply at a time, and
// different chats reply at the same time. Messages sent meanwhile wait in line.

export type Outcome = { kind: "finished" | "failed" | "stopped" | "quiet"; text: string };

/** What a Bot answers when a routine found nothing worth telling. */
export const NO_UPDATE = "[[no-update]]";

/** The chat is busy with a reply of another window, which is the one that may
 * change it. */
export const busyElsewhere = (chatId: string | undefined) =>
  !!chatId && !isRunning(chatId) && !!chats.get(chatId)?.messages.some((m) => m.pending);

/** Sends a message from the person. Without a chat it starts one, titled after
 * the message. */
export function send(botId: string, text: string, attachments: Attachment[] = [], replyTo?: string) {
  window.dispatchEvent(new Event("mellon:cheer"));
  let chatId = view.get().open[botId];
  if (!chatId || !chats.get(chatId)) {
    chatId = newChat(botId, text.slice(0, 60) || attachments[0]?.name || "New chat");
    openChat(botId, chatId);
  }
  const waiting = questions.get().chats[chatId];
  if (waiting && text && !attachments.length) return waiting.done(text);
  // Saved right away, so a file stays in the chat even if the reply fails.
  for (const a of attachments) keepAttachment(a).catch((e) => console.warn("Could not keep", a.name, e));
  const m: QueuedMessage = { id: crypto.randomUUID(), content: text, attachments, replyTo };
  if (isRunning(chatId) || chats.get(chatId)?.queue) {
    updateQueue(chatId, (q) => [...q, m]);
    if (!isRunning(chatId)) next(chatId);
  } else void run(chatId, m);
}

export function newChat(botId: string, title: string, routineId?: string) {
  const id = crypto.randomUUID();
  chats.add({ id, botId, title, createdAt: Date.now(), messages: [], ...(routineId ? { routineId } : {}) });
  return id;
}

export const stop = (chatId: string | undefined) => chatId && running.get().chats[chatId]?.stop();

/** Sends the first message in line, and the rest after it. */
export function next(chatId: string) {
  const [first] = chats.get(chatId)?.queue ?? [];
  if (!first || isRunning(chatId)) return;
  chats.update(chatId, { held: undefined });
  updateQueue(chatId, (q) => q.slice(1));
  void run(chatId, first);
}

export const unqueue = (chatId: string, id: string) => updateQueue(chatId, (q) => q.filter((m) => m.id !== id));

const others = (botId: string) => Object.values(running.get().chats).filter((r) => r.botId === botId);

/** Runs one message to its reply. Never fails: the outcome says how it went.
 * `from` is the Bot that passed it on, when one did. */
export async function run(
  chatId: string,
  message: QueuedMessage,
  routine?: { title: string; prompt: string },
  from?: { name: string; unattended: boolean },
): Promise<Outcome> {
  const chat = chats.get(chatId);
  if (!chat || isRunning(chatId)) return { kind: "failed", text: "" };
  const { botId } = chat;
  const replyId = crypto.randomUUID();
  const userMsg: Message = { ...message, role: "user", at: Date.now(), ...(routine ? { routine: routine.title } : {}), ...(from ? { from: from.name } : {}) };
  const ctrl = new AbortController();
  if (routine || from?.unattended) unattended.add(ctrl.signal);
  running.set((s) => ({ chats: { ...s.chats, [chatId]: { botId, stop: () => ctrl.abort() } } }));
  if (!routine) addTab(botId, chatId);
  chats.update(chatId, (c) => ({
    ...c,
    messages: [...c.messages, userMsg, { id: replyId, role: "assistant", content: "", pending: true, at: Date.now() }],
  }));
  const status = (text: string) => updateMessage(chatId, replyId, { status: text }, false);

  // The message leaves first; the Bot starts thinking once it has it.
  setMascot(botId, "sending");
  const sent = window.setTimeout(() => setMascot(botId, "thinking"), 450);
  // "Thinking…" and "Writing…" wait a moment, so quick replies don't flash them.
  let generic: number | undefined;
  const onStep = (step: Step) => {
    clearTimeout(generic);
    if (step.kind === "thinking" || step.kind === "writing") {
      generic = window.setTimeout(() => status(step.text), 700);
      return;
    }
    status(step.text);
    if (step.kind === "narrating") return;
    clearTimeout(sent);
    setMascot(botId, step.kind === "searching" ? "searching" : step.kind === "asking" ? "waiting" : "writing");
  };

  let kind: Outcome["kind"] = "finished";
  let failed = false;
  // The reply shows up whole, once it is done; until then the status line says
  // what the Bot is doing.
  let written = "";
  const extra: Partial<Message> = {};
  try {
    const { turns, prompt, refused, note, session } = await reply({
      botId,
      chatId,
      messageId: replyId,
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
      kind = "failed";
      failed = true;
      written ||= "I can't help with that one.";
    } else {
      Object.assign(extra, { turns, prompt, session });
      // The note joins the conversation only once a reply was built on it.
      if (note) updateMessage(chatId, userMsg.id, { note });
      if (routine && written.includes(NO_UPDATE)) kind = "quiet";
    }
  } catch (e) {
    // Stopping is not a failure: the Bot just goes back to idle.
    if (ctrl.signal.aborted) kind = "stopped";
    else {
      kind = "failed";
      failed = true;
      const why = friendlyError(e);
      written = written ? `${written}\n\n_${why}_` : why;
      if (needsSetup(e))
        toast("Set up replies in Settings", {
          action: { label: "Open Settings", onClick: () => openSettings("bot") },
        });
    }
  }
  clearTimeout(sent);
  clearTimeout(generic);
  running.set((s) => {
    const { [chatId]: _, ...rest } = s.chats;
    return { chats: rest };
  });

  if (kind === "quiet") {
    // Nothing to tell: the chat stays as it was.
    chats.update(chatId, (c) => ({ ...c, messages: c.messages.filter((m) => m.id !== userMsg.id && m.id !== replyId) }));
  } else {
    updateMessage(chatId, replyId, (m) => ({
      ...extra,
      pending: false,
      status: undefined,
      at: Date.now(),
      content: written.trim() || (m.attachments?.length ? "" : kind === "finished" ? "Done." : "Stopped."),
      failed: failed || (!written && kind !== "finished") || undefined,
    }));
  }

  // A reply that lands while you are elsewhere waits for you: unread dot, an
  // alert and a notification.
  const waits = (kind === "finished" || (kind === "failed" && !!routine)) && !isOnScreen(botId, chatId);
  if (waits) {
    botStore.set((s) => ({ unread: s.unread.includes(botId) ? s.unread : [...s.unread, botId] }));
    const bot = botStore.get().bots.find((b) => b.id === botId);
    // Work passed on is reported by the Bot that asked for it.
    if (bot && !from) notify(routine ? `${bot.name}: ${routine.title}` : bot.name, preview(written, 160) || "Your file is ready", chatId);
  }
  if (others(botId).length) setMascot(botId, "thinking");
  else setMascot(botId, kind === "finished" || kind === "failed" ? (waits ? "alerting" : kind) : "idle");

  const queue = chats.get(chatId)?.queue;
  if (queue) {
    if (kind === "finished" || kind === "quiet") next(chatId);
    else chats.update(chatId, { held: true });
  }
  return { kind, text: written };
}

/** A Bot window that closes while it works stays, unseen, until it is done. */
export async function finishBeforeClosing() {
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const win = getCurrentWindow();
  if (!win.label.startsWith("bot-")) return;
  await win.onCloseRequested(async (e) => {
    if (!Object.keys(running.get().chats).length) return;
    e.preventDefault();
    await win.hide();
    const unsubscribe = running.subscribe(async () => {
      if (Object.keys(running.get().chats).length) return;
      unsubscribe();
      await chats.saved();
      await win.destroy();
    });
  });
}
