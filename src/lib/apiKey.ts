import { prefs } from "./app";

// API keys are kept in the system keychain by the Tauri side. The
// browser preview (no Tauri) keeps them in localStorage so the UI can be tried.
const isTauri = "__TAURI_INTERNALS__" in window;

export type KeyProvider = "openrouter" | "anthropic";
const devKey = (p: KeyProvider) => (p === "anthropic" ? "ownbot:dev-api-key" : `ownbot:dev-api-key:${p}`);

async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

const hintOf = (key: string) => `…${key.slice(-4)}`;

export async function getApiKey(provider: KeyProvider): Promise<string | null> {
  if (!isTauri) return localStorage.getItem(devKey(provider));
  return call<string | null>("api_key_get", { provider });
}

/** Which key is saved, as its last four characters; null when there is none. */
export async function apiKeyHint(provider: KeyProvider): Promise<string | null> {
  if (!isTauri) {
    const key = localStorage.getItem(devKey(provider));
    return key ? hintOf(key) : null;
  }
  return call<string | null>("api_key_hint", { provider });
}

export async function saveApiKey(provider: KeyProvider, key: string): Promise<string> {
  if (!isTauri) {
    localStorage.setItem(devKey(provider), key.trim());
    return hintOf(key.trim());
  }
  return call<string>("api_key_set", { provider, key });
}

export async function deleteApiKey(provider: KeyProvider): Promise<void> {
  if (!isTauri) return localStorage.removeItem(devKey(provider));
  await call("api_key_delete", { provider });
}

/** Earlier versions kept the key in the app's preferences; move it over once. */
export async function migrateApiKey() {
  const old = prefs.get().apiKey?.trim();
  if (!old) return;
  try {
    await saveApiKey("anthropic", old);
    prefs.set({ apiKey: "" });
  } catch (e) {
    console.error("Could not move the API key to the keychain", e);
  }
}
