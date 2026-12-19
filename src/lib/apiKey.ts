import { prefs } from "./app";
import { call, isTauri } from "./tauri";

// API keys are kept in the system keychain by the Tauri side. The
// browser preview (no Tauri) keeps them in localStorage so the UI can be tried.
export type KeyProvider = "openrouter" | "anthropic" | `app-${string}`;
const devKey = (p: KeyProvider) => (p === "anthropic" ? "mellon:dev-api-key" : `mellon:dev-api-key:${p}`);

const hintOf = (key: string) => `…${key.slice(-4)}`;

// macOS can ask for the Mac's password whenever a key is read, so its last four
// characters are kept here and showing them reads nothing.
const hintKey = (p: KeyProvider) => `mellon:key-hint:${p}`;
function keepHint(provider: KeyProvider, hint: string | null) {
  if (provider.startsWith("app-")) return;
  if (hint) localStorage.setItem(hintKey(provider), hint);
  else localStorage.removeItem(hintKey(provider));
}

export async function getApiKey(provider: KeyProvider): Promise<string | null> {
  if (!isTauri) return localStorage.getItem(devKey(provider));
  const key = await call<string | null>("api_key_get", { provider });
  keepHint(provider, key && hintOf(key));
  return key;
}

/** Which key is saved, as its last four characters; null when there is none, and
 * empty when there is one that was not read since. */
export async function apiKeyHint(provider: KeyProvider): Promise<string | null> {
  if (!isTauri) {
    const key = localStorage.getItem(devKey(provider));
    return key ? hintOf(key) : null;
  }
  if (!(await call<boolean>("api_key_saved", { provider }))) return null;
  return localStorage.getItem(hintKey(provider)) ?? "";
}

export async function saveApiKey(provider: KeyProvider, key: string): Promise<string> {
  if (!isTauri) {
    localStorage.setItem(devKey(provider), key.trim());
    return hintOf(key.trim());
  }
  const hint = await call<string>("api_key_set", { provider, key });
  keepHint(provider, hint);
  return hint;
}

export async function deleteApiKey(provider: KeyProvider): Promise<void> {
  if (!isTauri) return localStorage.removeItem(devKey(provider));
  await call("api_key_delete", { provider });
  keepHint(provider, null);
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
