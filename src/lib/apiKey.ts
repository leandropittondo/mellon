import { prefs } from "./app";

// The Anthropic API key is kept in the system keychain by the Tauri side. The
// browser preview (no Tauri) keeps it in localStorage so the UI can be tried.
const isTauri = "__TAURI_INTERNALS__" in window;
const DEV_KEY = "ownbot:dev-api-key";

async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

const hintOf = (key: string) => `…${key.slice(-4)}`;

export async function getApiKey(): Promise<string | null> {
  if (!isTauri) return localStorage.getItem(DEV_KEY);
  return call<string | null>("api_key_get");
}

/** Which key is saved, as its last four characters; null when there is none. */
export async function apiKeyHint(): Promise<string | null> {
  if (!isTauri) {
    const key = localStorage.getItem(DEV_KEY);
    return key ? hintOf(key) : null;
  }
  return call<string | null>("api_key_hint");
}

export async function saveApiKey(key: string): Promise<string> {
  if (!isTauri) {
    localStorage.setItem(DEV_KEY, key.trim());
    return hintOf(key.trim());
  }
  return call<string>("api_key_set", { key });
}

export async function deleteApiKey(): Promise<void> {
  if (!isTauri) return localStorage.removeItem(DEV_KEY);
  await call("api_key_delete");
}

/** Earlier versions kept the key in the app's preferences; move it over once. */
export async function migrateApiKey() {
  const old = prefs.get().apiKey?.trim();
  if (!old) return;
  try {
    await saveApiKey(old);
    prefs.set({ apiKey: "" });
  } catch (e) {
    console.error("Could not move the API key to the keychain", e);
  }
}
