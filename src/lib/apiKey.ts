import { prefs } from "./app";
import { call, isTauri } from "./tauri";

// API keys are kept in the system keychain by the Tauri side. The
// browser preview (no Tauri) keeps them in localStorage so the UI can be tried.
export type KeyProvider = "openrouter" | "anthropic" | `app-${string}`;
const devKey = (p: KeyProvider) => (p === "anthropic" ? "mellon:dev-api-key" : `mellon:dev-api-key:${p}`);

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
