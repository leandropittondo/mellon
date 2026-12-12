import { bots as seedBots, type Bot } from "./bots";
import { createStore } from "./store";

export type SettingsSection =
  "general" | "account" | "usage" | "bot" | "permissions" | "vault";

export type VaultItem = {
  id: string;
  kind: "login" | "payment" | "contact";
  title: string;
  subtitle: string;
};

export type Rule = { id: string; text: string };

export const prefs = createStore(
  {
    accent: "bot" as "bot" | "blue",
    language: "system",
    spellcheck: true,
    cmdEnter: false,
    microphone: "default",
    pointAndChat: true,
    openAtLogin: false,
    menuBar: true,
    autoUpdate: true,
    hwAccel: true,
    timezone: "auto",
    reviewMode: "auto",
    askFirst: [] as Rule[],
    neverAsk: [] as Rule[],
    localTasks: "always",
    readTexts: false,
    sendTexts: false,
    routeTraffic: true,
    securityKeys: true,
    dataSharing: false,
    notificationSound: "tick",
    vault: [] as VaultItem[],
  },
  "semibot:prefs",
);

export const botStore = createStore(
  {
    bots: seedBots,
    pinned: [] as string[],
    hidden: [] as string[],
    unread: [] as string[],
    sections: [] as { id: string; name: string; botIds: string[] }[],
    /** App ids connected to the account. */
    connected: [] as string[],
  },
  "semibot:bots",
);

export const ui = createStore({
  settingsOpen: false,
  settingsSection: "general" as SettingsSection,
  createBotOpen: false,
  connectAppsOpen: false,
  /** When set, Connect apps adds what you connect to this Bot. */
  connectForBot: null as string | null,
  manageBotId: null as string | null,
  shortcutsOpen: false,
  teachOpen: false,
  quickAskOpen: false,
  /** Screen capture picked for Point and Chat, waiting to be sent. */
  pickAttachment: null as import("./bots").Attachment | null,
});

export function openSettings(section: SettingsSection = "general") {
  ui.set({ settingsOpen: true, settingsSection: section });
}

export function addBot(bot: Bot) {
  botStore.set((s) => ({ bots: [...s.bots, bot] }));
}

export function updateBot(id: string, patch: Partial<Bot>) {
  botStore.set((s) => ({
    bots: s.bots.map((b) => (b.id === id ? { ...b, ...patch } : b)),
  }));
}
