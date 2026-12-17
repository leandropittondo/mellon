import { botStore, prefs } from "./app";
import { chats, lastAt } from "./chats";
import { createStore } from "./store";

// What this window shows: the Bot, and for each Bot its open chat and its tabs.
// A Bot with no open chat shows the home screen, and sending starts a new chat.

function firstBot() {
  const { bots, hidden } = botStore.get();
  const id = new URLSearchParams(location.search).get("bot");
  return id && bots.some((b) => b.id === id) ? id : bots.filter((b) => !hidden.includes(b.id))[0].id;
}

export const view = createStore({
  botId: firstBot(),
  open: {} as Record<string, string | undefined>,
  /** Closing a tab keeps the chat. */
  tabs: {} as Record<string, string[]>,
});

// Bots visited, for Command [ and Command ].
const trail = { ids: [view.get().botId], at: 0 };

export function selectBot(id: string) {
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

export function addTab(botId: string, chatId: string) {
  const mine = view.get().tabs[botId] ?? [];
  if (!mine.includes(chatId)) view.set((v) => ({ tabs: { ...v.tabs, [botId]: [...mine, chatId] } }));
}

export function openChat(botId: string, chatId: string | undefined) {
  view.set((v) => ({ open: { ...v.open, [botId]: chatId } }));
  if (!chatId) return;
  addTab(botId, chatId);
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

/** Closing the tab on screen moves to its neighbour, or to a new chat. */
export function closeTab(botId: string, chatId: string) {
  const { tabs, open } = view.get();
  const list = tabs[botId] ?? [];
  const rest = list.filter((x) => x !== chatId);
  view.set({ tabs: { ...tabs, [botId]: rest } });
  if (open[botId] === chatId) openChat(botId, rest[Math.min(list.indexOf(chatId), rest.length - 1)]);
}

/** From the list, a Bot opens where you left it: its open chat, else its latest. */
export function pickBot(id: string) {
  selectBot(id);
  const { open, tabs } = view.get();
  if (open[id]) return;
  const mine = chats.all().filter((c) => c.botId === id && !c.archived);
  const latest = mine.sort((a, b) => lastAt(a) - lastAt(b))[mine.length - 1]?.id;
  const last = tabs[id]?.[tabs[id].length - 1] ?? latest;
  if (last) openChat(id, last);
}

/** True when the person is looking at this chat. */
export const isOnScreen = (botId: string, chatId: string) => {
  const v = view.get();
  return v.botId === botId && v.open[botId] === chatId && document.hasFocus();
};

export const toggleRail = () => prefs.set((p) => ({ railOpen: !p.railOpen }));
