import { prefs, ui } from "./app";

export const POINT_AND_CHAT_SHORTCUT = "Alt+Space";

// System-wide ⌥Space: brings the main window forward and opens Point and Chat.
// Only the main window registers it, and only while the setting is on.
export async function initGlobalShortcut() {
  if (!("__TAURI_INTERNALS__" in window)) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const win = getCurrentWindow();
  if (win.label !== "main") return;
  const gs = await import("@tauri-apps/plugin-global-shortcut");

  const sync = async (enabled: boolean) => {
    try {
      const registered = await gs.isRegistered(POINT_AND_CHAT_SHORTCUT);
      if (enabled && !registered) {
        await gs.register(POINT_AND_CHAT_SHORTCUT, async (e) => {
          if (e.state !== "Pressed") return;
          await win.unminimize();
          await win.show();
          await win.setFocus();
          ui.set({ quickAskOpen: true });
        });
      } else if (!enabled && registered) {
        await gs.unregister(POINT_AND_CHAT_SHORTCUT);
      }
    } catch (err) {
      // Another app may own the shortcut; the in-window ⌥Space still works.
      console.warn("Point and Chat shortcut unavailable", err);
    }
  };

  let enabled = prefs.get().pointAndChat;
  await sync(enabled);
  prefs.subscribe(() => {
    const next = prefs.get().pointAndChat;
    if (next !== enabled) {
      enabled = next;
      sync(enabled);
    }
  });
}
