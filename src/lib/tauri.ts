export const isTauri = "__TAURI_INTERNALS__" in window;

/** Calls a command of the desktop side. */
export async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

/** The window that runs routines and cleans up after a restart. Bot windows,
 * opened from it, only show their Bot. */
export const isMainWindow = !new URLSearchParams(location.search).has("bot");
