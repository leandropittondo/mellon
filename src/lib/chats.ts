import { botStore } from "./app";
import { type Attachment, type Chat, type Message, preview, type QueuedMessage } from "./bots";
import { createCollection } from "./db";
import { mapAttachments, pruneFiles, restoreFiles, withoutFileData } from "./images";
import { library } from "./library";
import { createStore } from "./store";
import { isMainWindow } from "./tauri";

// Every conversation, the replies in progress in this window, and the search
// over them.

/** Chats with a reply in progress in this window. */
export const running = createStore({ chats: {} as Record<string, { botId: string; stop: () => void }> });
export const isRunning = (chatId: string | undefined) => !!chatId && chatId in running.get().chats;

export const chats = createCollection<Chat>("chats", {
  toDisk: withoutFileData,
  fromDisk: (c) => (isMainWindow ? settled(c) : c),
  keep: isRunning,
});

/** A chat after a restart: nothing is in progress any more. */
function settled(saved: Chat): Chat {
  // Addresses from an earlier run lead nowhere.
  const c = mapAttachments(saved, (a) => (a.url?.startsWith("blob:") ? { ...a, url: undefined } : a));
  return {
    ...c,
    held: !!c.queue?.length,
    messages: c.messages
      // A reply cut off by a quit is kept as far as it got.
      .filter((m) => !(m.pending && !m.content && !m.questions?.length && !m.apps?.length && !m.tasks?.length && !m.attachments?.length))
      .map((m) =>
        m.pending
          ? { ...m, pending: false, status: undefined, turns: undefined, questions: m.questions?.map((q) => (q.answers ? q : { ...q, closed: true })) }
          : m,
      ),
  };
}

const OLD_KEY = "mellon:chats";

/** Chats used to be in the web view's storage. They move to the database once,
 * and leave the old place only after the copy was read back. */
async function moveOldChats() {
  const raw = localStorage.getItem(OLD_KEY);
  if (!raw) return;
  const old = JSON.parse(raw) as Chat[];
  const missing = old.filter((c) => !chats.get(c.id));
  if (missing.length) chats.add(...missing.map(settled));
  if (!(await chats.saved())) return;
  const now = new Map((await chats.stored()).map((c) => [c.id, c.messages.length]));
  if (old.every((c) => now.has(c.id) && now.get(c.id)! >= settled(c).messages.length)) localStorage.removeItem(OLD_KEY);
}

export async function loadChats() {
  await chats.load();
  if (isMainWindow) await moveOldChats().catch((e) => console.error("Could not move the old chats", e));
  restoreFiles(chats.all()).then((urls) => {
    if (!urls.size) return;
    const withUrl = (a: Attachment) => (urls.has(a.id) ? { ...a, url: urls.get(a.id) } : a);
    chats.store.set((s) => ({ items: s.items.map((c) => mapAttachments(c, withUrl)) }));
  }, console.warn);
  // Files of deleted messages go with them.
  let timer = 0;
  const prune = () => pruneFiles(chats.all(), (id) => !!library.get(id)).catch(() => {});
  prune();
  chats.store.subscribe(() => {
    clearTimeout(timer);
    timer = window.setTimeout(prune, 2000);
  });
}

export const updateMessage = (chatId: string, id: string, change: Partial<Message> | ((m: Message) => Partial<Message>), save = true) =>
  chats.update(
    chatId,
    (c) => ({ ...c, messages: c.messages.map((m) => (m.id === id ? { ...m, ...(typeof change === "function" ? change(m) : change) } : m)) }),
    save,
  );

/** Rewrites the past: the model's stored turns (reasoning, tool calls) and the
 * summary no longer match it, so the chat goes back to plain text. */
export const rewrite = (chatId: string, fn: (messages: Message[]) => Message[]) =>
  chats.update(chatId, (c) => {
    const messages = fn(c.messages).map((m) => ({ ...m, turns: undefined, session: undefined }));
    return { ...c, messages, summary: undefined };
  });

export const updateQueue = (chatId: string, fn: (q: QueuedMessage[]) => QueuedMessage[]) =>
  chats.update(chatId, (c) => {
    const queue = fn(c.queue ?? []);
    return { ...c, queue: queue.length ? queue : undefined, held: queue.length ? c.held : undefined };
  });

/** When something last happened in a chat. */
export const lastAt = (c: Chat) => c.messages[c.messages.length - 1]?.at ?? c.createdAt;

/** A chat the person never wrote in: a routine's, or a task Mellon passed on. */
export const isSideChat = (c: Chat) => !!c.routineId || (c.messages.some((m) => m.from) && c.messages.every((m) => m.role !== "user" || !!m.from));

/** The conversation a Bot opens on: the one last used with the person, or
 * whatever there is. */
export function mainChat(botId: string): Chat | undefined {
  const mine = chats.all().filter((c) => c.botId === botId && !c.archived && c.messages.length);
  const latest = (list: Chat[]) => list.sort((a, b) => lastAt(b) - lastAt(a))[0];
  return latest(mine.filter((c) => !isSideChat(c))) ?? latest(mine);
}

export type Found = { chat: Chat; message?: Message; snippet: string; at: number };

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Messages with every word of the query, newest first. Accents and case don't
 * matter. One result per chat, unless `all`. */
export function searchChats(query: string, { botId, all = false, limit = 50 }: { botId?: string; all?: boolean; limit?: number } = {}): Found[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const has = (text: string) => {
    const p = plain(text);
    return words.every((w) => p.includes(w));
  };
  const bots = new Set(botStore.get().bots.map((b) => b.id));
  const out: Found[] = [];
  for (const chat of chats.all()) {
    if ((botId && chat.botId !== botId) || !bots.has(chat.botId)) continue;
    const hits = chat.messages.filter((m) => !m.pending && (has(m.content) || m.attachments?.some((a) => has(a.name)))).reverse();
    for (const m of all ? hits : hits.slice(0, 1)) out.push({ chat, message: m, snippet: around(m.content, words), at: m.at ?? chat.createdAt });
    if (!hits.length && has(chat.title)) out.push({ chat, snippet: preview(chat.messages[chat.messages.length - 1]?.content ?? "", 120), at: lastAt(chat) });
  }
  return out.sort((a, b) => b.at - a.at).slice(0, limit);
}

/** The part of a text where the words are. */
function around(text: string, words: string[], size = 140) {
  const clean = preview(text, 100_000);
  const p = plain(clean);
  const at = Math.min(...words.map((w) => p.indexOf(w)).filter((i) => i >= 0), p.length);
  const from = Math.max(0, at - 40);
  return `${from ? "…" : ""}${clean.slice(from, from + size)}`;
}
