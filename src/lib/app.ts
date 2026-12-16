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
    summon: true,
    openAtLogin: false,
    menuBar: true,
    autoUpdate: true,
    hwAccel: true,
    timezone: "auto",
    reviewMode: "auto",
    askFirst: [] as Rule[],
    neverAsk: [] as Rule[],
    localTasks: "always",
    /** The Bot may ask to see and control apps on this Mac. */
    computerUse: true,
    readTexts: false,
    sendTexts: false,
    routeTraffic: true,
    securityKeys: true,
    dataSharing: false,
    notificationSound: "tick",
    vault: [] as VaultItem[],
    /** The list of Bots on the left. */
    railOpen: true,
    /** Who replies: DeepSeek through an OpenRouter key ("openrouter"), the
     * person's own Claude Code ("claude-code", their Claude plan) or Claude
     * with an Anthropic API key ("api-key"). */
    replyWith: "openrouter" as "openrouter" | "claude-code" | "api-key",
    /** No longer used: the key moved to the system keychain (see apiKey.ts).
     * Kept so an old saved value can be found and moved. */
    apiKey: "",
  },
  "ownbot:prefs",
);

export const botStore = createStore(
  {
    bots: seedBots,
    pinned: [] as string[],
    hidden: [] as string[],
    unread: [] as string[],
    /** Folders in the list of Bots. A Bot sits in one folder at most. */
    sections: [] as Folder[],
    /** App ids connected to the account. */
    connected: [] as string[],
    /** Accounts signed in per app. */
    accounts: [] as import("./bots").AppAccount[],
  },
  "ownbot:bots",
);

export const ui = createStore({
  settingsOpen: false,
  settingsSection: "general" as SettingsSection,
  createBotOpen: false,
  connectAppsOpen: false,
  /** When set, Connect apps adds what you connect to this Bot. */
  connectForBot: null as string | null,
  manageBotId: null as string | null,
  deleteBotId: null as string | null,
  shortcutsOpen: false,
  teachOpen: false,
  quickAskOpen: false,
  /** A question that waits for the person while the Bot uses an app. */
  ask: null as import("./computer").Ask | null,
  /** Screen capture picked for Summon, waiting to be sent. */
  pickAttachment: null as import("./bots").Attachment | null,
});

export function openSettings(section: SettingsSection = "general") {
  ui.set({ settingsOpen: true, settingsSection: section });
}

export function addBot(bot: Bot) {
  botStore.set((s) => ({ bots: [...s.bots, bot] }));
}

/** Signs in one more account for an app (simulated) and returns it. */
export function addAccount(appId: string, appName: string) {
  const n = botStore.get().accounts.filter((a) => a.appId === appId).length + 1;
  const account = { id: crypto.randomUUID(), appId, name: `${appName} ${n}` };
  botStore.set((s) => ({
    accounts: [...s.accounts, account],
    connected: s.connected.includes(appId) ? s.connected : [...s.connected, appId],
  }));
  return account;
}

export type Folder = { id: string; name: string; botIds: string[]; collapsed?: boolean };

/** Creates a folder, optionally moving a Bot into it, and returns its id. */
export function addFolder(botId?: string) {
  const names = new Set(botStore.get().sections.map((f) => f.name));
  let name = "New folder";
  for (let n = 2; names.has(name); n++) name = `New folder ${n}`;
  const id = crypto.randomUUID();
  botStore.set((s) => ({
    sections: [
      ...s.sections.map((f) => (botId ? { ...f, botIds: f.botIds.filter((x) => x !== botId) } : f)),
      { id, name, botIds: botId ? [botId] : [] },
    ],
  }));
  return id;
}

export function updateFolder(id: string, patch: Partial<Folder>) {
  botStore.set((s) => ({ sections: s.sections.map((f) => (f.id === id ? { ...f, ...patch } : f)) }));
}

/** Deletes a folder; its Bots go back to the main list. */
export function deleteFolder(id: string) {
  botStore.set((s) => ({ sections: s.sections.filter((f) => f.id !== id) }));
}

/** Moves a Bot into a folder, or out of every folder with null. */
export function moveToFolder(botId: string, folderId: string | null) {
  botStore.set((s) => ({
    sections: s.sections.map((f) => {
      const rest = f.botIds.filter((x) => x !== botId);
      return f.id === folderId ? { ...f, botIds: [...rest, botId], collapsed: false } : { ...f, botIds: rest };
    }),
  }));
}

export function updateBot(id: string, patch: Partial<Bot>) {
  botStore.set((s) => ({
    bots: s.bots.map((b) => (b.id === id ? { ...b, ...patch } : b)),
  }));
}
