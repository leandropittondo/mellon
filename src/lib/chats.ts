import { type Attachment, type Chat, type Message } from "./bots";
import { createCollection } from "./db";
import { mapAttachments, pruneFiles, restoreFiles, withoutFileData } from "./images";
import { createStore } from "./store";
import { isMainWindow } from "./tauri";

// Every conversation, the replies in progress in this window.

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
    messages: c.messages
      // A reply cut off by a quit is kept as far as it got.
      .filter((m) => !(m.pending && !m.content))
      .map((m) =>
        m.pending
          ? { ...m, pending: false, status: undefined, turns: undefined }
          : m,
      ),
  };
}

const OLD_KEY = "ownbot:chats";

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
  const prune = () => pruneFiles(chats.all()).catch(() => {});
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

/** Rewrites the past: the model's stored turns (reasoning, tool calls) no longer
 * match it, so the chat goes back to plain text. */
export const rewrite = (chatId: string, fn: (messages: Message[]) => Message[]) =>
  chats.update(chatId, (c) => {
    const messages = fn(c.messages).map((m) => ({ ...m, turns: undefined, session: undefined }));
    return { ...c, messages };
  });

/** When something last happened in a chat. */
export const lastAt = (c: Chat) => c.messages[c.messages.length - 1]?.at ?? c.createdAt;
