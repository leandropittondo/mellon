// Opens a conversation in its own window: a Tauri webview window in the app,
// a browser window in dev.
export async function openBotWindow(botId: string, title: string) {
  const url = `/?bot=${encodeURIComponent(botId)}`;
  if ("__TAURI_INTERNALS__" in window) {
    const { WebviewWindow } = await import("@tauri-apps/api/webviewWindow");
    const { LogicalPosition } = await import("@tauri-apps/api/dpi");
    const label = `bot-${botId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const existing = await WebviewWindow.getByLabel(label);
    if (existing) return existing.setFocus();
    new WebviewWindow(label, {
      url,
      title,
      width: 820,
      height: 700,
      minWidth: 560,
      minHeight: 480,
      titleBarStyle: "overlay",
      hiddenTitle: true,
      trafficLightPosition: new LogicalPosition(16, 20),
    });
    return;
  }
  window.open(url, "_blank", "width=820,height=700");
}

export function initialBotFromUrl() {
  return new URLSearchParams(location.search).get("bot");
}
