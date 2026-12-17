import { prefs, ui } from "./app";
import { call, isMainWindow, isTauri } from "./tauri";

// Mellon as a Mac app: notifications, the menu bar icon, and opening at login.

/** Tells the person something while they are elsewhere. A click opens the chat.
 * False when they turned it off in the system. */
export async function notify(title: string, body: string, chat?: string): Promise<boolean> {
  const { notifications, notificationSound: sound } = prefs.get();
  if (!notifications) return true;
  try {
    if (isTauri) return await call<boolean>("notify", { title, body, sound: sound === "none" ? null : `${["chime", "pop"].includes(sound) ? sound : "tick"}.wav`, chat });
    if ("Notification" in window && Notification.permission === "granted") new Notification(title, { body });
  } catch (e) {
    console.warn("Could not notify", e);
  }
  return true;
}

export async function opensAtLogin() {
  return isTauri && (await import("@tauri-apps/plugin-autostart")).isEnabled();
}
export async function setOpensAtLogin(on: boolean) {
  const a = await import("@tauri-apps/plugin-autostart");
  await (on ? a.enable() : a.disable());
}

/** Keeps the desktop side in step with the settings, and calls `tick` every few
 * seconds, with the window closed too. Only the main window does this. */
export async function initDesktop({ tick, newChat, openChat }: { tick: () => void; newChat: () => void; openChat: (id: string) => void }) {
  if (!isMainWindow) return;
  if (!isTauri) {
    setInterval(tick, 15_000);
    return;
  }
  const { listen } = await import("@tauri-apps/api/event");
  await listen("desktop:tick", tick);
  await listen("desktop:new-chat", newChat);
  await listen("desktop:summon", () => ui.set({ quickAskOpen: true }));
  await listen<string>("desktop:open-chat", (e) => openChat(e.payload));
  let last = "";
  const sync = () => {
    const { menuBar, keepRunning } = prefs.get();
    const now = `${menuBar} ${keepRunning}`;
    if (now === last) return;
    last = now;
    call("desktop_sync", { menuBar, keepRunning }).catch(console.warn);
  };
  sync();
  prefs.subscribe(sync);
}
