import type { Attachment } from "./bots";
import { ui } from "./app";
import { toast } from "../components/ui/Toast";

export const isTauri = "__TAURI_INTERNALS__" in window;
export const isPickerWindow = new URLSearchParams(location.search).has("picker");

export type PickResult = { dataUrl: string; label: string } | null;

/**
 * Summon: hides the main window, covers the monitor under the cursor
 * with a transparent picker window and, when something is picked, reopens
 * Summon with the capture attached.
 */
export async function startPick() {
  if (!isTauri) return;
  const { invoke } = await import("@tauri-apps/api/core");
  // Without it macOS captures only the wallpaper.
  if (!(await invoke<boolean>("screen_access", { prompt: true }))) {
    toast("Allow Pronto to record the screen", {
      type: "error",
      description: "Turn it on in System Settings, Privacy & Security, then reopen Pronto.",
    });
    return;
  }
  const { getCurrentWindow, cursorPosition, monitorFromPoint, currentMonitor } = await import("@tauri-apps/api/window");
  const { WebviewWindow } = await import("@tauri-apps/api/webviewWindow");
  const { listen } = await import("@tauri-apps/api/event");
  const main = getCurrentWindow();

  const cur = await cursorPosition();
  const mon = (await monitorFromPoint(cur.x, cur.y)) ?? (await currentMonitor());
  if (!mon) return;
  const pos = mon.position.toLogical(mon.scaleFactor);
  const size = mon.size.toLogical(mon.scaleFactor);

  ui.set({ quickAskOpen: false });
  await main.hide();

  const unlisten = await listen<PickResult>("picker:done", async (e) => {
    unlisten();
    await main.show();
    await main.setFocus();
    const r = e.payload;
    if (r) {
      const att: Attachment = {
        id: crypto.randomUUID(),
        name: r.label ? `${r.label}.png` : "Screen selection.png",
        size: Math.round((r.dataUrl.length * 3) / 4),
        type: "image/png",
        url: r.dataUrl,
      };
      ui.set({ pickAttachment: att, quickAskOpen: true });
    } else {
      ui.set({ quickAskOpen: true });
    }
  });

  const existing = await WebviewWindow.getByLabel("picker");
  await existing?.close();
  new WebviewWindow("picker", {
    url: "/?picker=1",
    x: pos.x,
    y: pos.y,
    width: size.width,
    height: size.height,
    transparent: true,
    decorations: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    shadow: false,
    resizable: false,
    focus: true,
    visibleOnAllWorkspaces: true,
  });
}
