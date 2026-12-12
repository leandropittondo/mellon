import { useSyncExternalStore } from "react";

export type ThemePref = "system" | "light" | "dark";

const KEY = "semibot:theme";
const media = window.matchMedia("(prefers-color-scheme: dark)");
const listeners = new Set<() => void>();

let pref: ThemePref = readPref();

function readPref(): ThemePref {
  const v = localStorage.getItem(KEY);
  return v === "light" || v === "dark" ? v : "system";
}

function resolved(): "light" | "dark" {
  return pref === "system" ? (media.matches ? "dark" : "light") : pref;
}

function apply() {
  const root = document.documentElement;
  // Suppress every transition for one frame so the swap doesn't animate.
  root.setAttribute("data-theme-switching", "");
  root.setAttribute("data-theme", resolved());
  requestAnimationFrame(() =>
    requestAnimationFrame(() => root.removeAttribute("data-theme-switching")),
  );
  listeners.forEach((l) => l());
}

media.addEventListener("change", () => pref === "system" && apply());
window.addEventListener("storage", (e) => {
  if (e.key === KEY) {
    pref = readPref();
    apply();
  }
});

export function initTheme() {
  document.documentElement.setAttribute("data-theme", resolved());
}

export function setThemePref(next: ThemePref) {
  pref = next;
  if (next === "system") localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, next);
  apply();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useTheme() {
  const value = useSyncExternalStore(subscribe, () => pref);
  const theme = useSyncExternalStore(subscribe, resolved);
  return { pref: value, theme, setPref: setThemePref };
}
