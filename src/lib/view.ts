import { botStore, prefs } from "./app";
import { chats, lastAt, mainChat } from "./chats";
import { createStore } from "./store";

// What this window shows: the Bot, and for each Bot its open chat. A Bot with no
// open chat shows the home screen, and sending starts a new chat.

function firstBot() {
  const { bots, hidden } = botStore.get();
  const id = new URLSearchParams(location.search).get("bot");
  return id && bots.some((b) => b.id === id) ? id : bots.filter((b) => !hidden.includes(b.id))[0].id;
}

export const view = createStore({
  botId: firstBot(),
  open: {} as Record<string, string | undefined>,
});

// Bots visited, for Command [ and Command ].
const trail = { ids: [view.get().botId], at: 0 };

function selectBot(id: string) {
  if (trail.ids[trail.at] !== id) {
    trail.ids = [...trail.ids.slice(0, trail.at + 1), id].slice(-50);
    trail.at = trail.ids.length - 1;
  }
  view.set({ botId: id });
}

export function walk(by: number) {
  const next = trail.at + by;
  if (next < 0 || next >= trail.ids.length) return;
  trail.at = next;
  if (botStore.get().bots.some((b) => b.id === trail.ids[next])) view.set({ botId: trail.ids[next] });
}

export function openChat(botId: string, chatId: string | undefined) {
  view.set((v) => ({ open: { ...v.open, [botId]: chatId } }));
  if (chats.get(chatId)?.archived) chats.update(chatId, { archived: false });
}

/** Shows a chat, whichever Bot it belongs to, and the message when given. */
export function goTo(chatId: string, messageId?: string) {
  const chat = chats.get(chatId);
  if (!chat) return;
  selectBot(chat.botId);
  openChat(chat.botId, chatId);
  if (messageId) setTimeout(() => window.dispatchEvent(new CustomEvent("mellon:show-message", { detail: messageId })), 60);
}

/** A Bot opens on its conversation, or on the chat with the news when it has
 * some, such as a routine's. */
export function pickBot(id: string) {
  const news = botStore.get().unread.includes(id);
  selectBot(id);
  const mine = chats.all().filter((c) => c.botId === id && !c.archived && c.messages.length);
  const chat = news ? mine.sort((a, b) => lastAt(b) - lastAt(a))[0] : mainChat(id);
  openChat(id, chat?.id);
  if (news) botStore.set((s) => ({ unread: s.unread.filter((x) => x !== id) }));
}

/** True when the person is looking at this chat. */
export const isOnScreen = (botId: string, chatId: string) => {
  const v = view.get();
  return v.botId === botId && v.open[botId] === chatId && document.hasFocus();
};

export const toggleRail = () => prefs.set((p) => ({ railOpen: !p.railOpen }));
