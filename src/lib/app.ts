import { bots as seedBots, type Bot } from "./bots";
import { createStore } from "./store";

export type SettingsSection =
  "general" | "usage" | "bot" | "permissions";

export type Rule = { id: string; text: string };

export const prefs = createStore(
  {
    accent: "bot" as "bot" | "blue",
    cmdEnter: false,
    summon: true,
    /** In the menu bar even with the window closed, so routines still run. */
    keepRunning: true,
    menuBar: true,
    notifications: true,
    reviewMode: "auto" as "auto" | "always" | "never",
    askFirst: [] as Rule[],
    neverAsk: [] as Rule[],
    /** The Bot may ask to see and control apps on this Mac. */
    computerUse: true,
    /** Hold the shortcut in any app and say what to do (see talk.ts). */
    /** False until the welcome guide is done or closed (see Onboarding.tsx). */
    onboarded: false,
    /** The guide's step, kept so it comes back after Mellon reopens. */
    onboardStep: 0,
    talk: false,
    /** "do" uses the app, "show" points and explains, "rehearse" only shows
     * where it would act. */
    talkMode: "do" as "do" | "show" | "rehearse",
    /** The language spoken; "auto" follows the chats. */
    talkLanguage: "auto",
    talkAloud: false,
    notificationSound: "tick",
    /** ⌥M starts and stops recording a meeting (see meetings.ts). */
    meetingShortcut: true,
    /** The language spoken in meetings; "auto" is the one you talk to Bots in. */
    meetingLanguage: "auto",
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
  "mellon:prefs",
);

export const botStore = createStore(
  {
    bots: seedBots,
    pinned: [] as string[],
    hidden: [] as string[],
    unread: [] as string[],
    /** Groups in the list of Bots. A Bot sits in one group at most. */
    sections: [] as Folder[],
  },
  "mellon:bots",
);

export const ui = createStore({
  settingsOpen: false,
  settingsSection: "general" as SettingsSection,
  createBotOpen: false,
  /** The group a new Bot goes into. */
  createBotIn: null as string | null,
  connectAppsOpen: false,
  /** When set, Connect apps adds what you connect to this Bot. */
  connectForBot: null as string | null,
  /** The app Connect apps opens on, when a Bot needs the person to finish. */
  connectTo: null as { appId: string; url?: string; name?: string; needsClient?: boolean } | null,
  /** The routine being written: a saved one, or a new one for a Bot. */
  routine: null as { botId: string; id?: string } | null,
  manageBotId: null as string | null,
  deleteBotId: null as string | null,
  shortcutsOpen: false,
  /** The skill being written: a saved one, or a new one. */
  teach: null as { id?: string } | null,
  quickAskOpen: false,
  /** What Bots wait for the person to approve, one at a time. */
  asks: [] as import("./approvals").Ask[],
  /** Screen capture picked for Summon, waiting to be sent. */
  pickAttachment: null as import("./bots").Attachment | null,
});

export function openSettings(section: SettingsSection = "general") {
  ui.set({ settingsOpen: true, settingsSection: section });
}

export function addBot(bot: Bot) {
  botStore.set((s) => ({ bots: [...s.bots, bot] }));
}

export type Folder = { id: string; name: string; botIds: string[]; collapsed?: boolean };

/** Creates a folder, optionally moving a Bot into it, and returns its id. */
export function addFolder(botId?: string) {
  const names = new Set(botStore.get().sections.map((f) => f.name));
  let name = "New group";
  for (let n = 2; names.has(name); n++) name = `New group ${n}`;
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
