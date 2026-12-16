import { useSyncExternalStore } from "react";

export type Store<T> = {
  get: () => T;
  set: (patch: Partial<T> | ((s: T) => Partial<T>)) => void;
  subscribe: (l: () => void) => () => void;
};

/** Minimal external store; pass `persistKey` to keep it in localStorage. */
export function createStore<T extends object>(
  init: T,
  persistKey?: string,
): Store<T> {
  let state = init;
  if (persistKey) {
    try {
      const saved = localStorage.getItem(persistKey);
      if (saved) state = { ...init, ...JSON.parse(saved) };
    } catch {
      // ignore corrupt storage
    }
  }
  const listeners = new Set<() => void>();
  // Another window changed it: take its version, or the next save here undoes it.
  if (persistKey)
    window.addEventListener("storage", (e) => {
      if (e.key !== persistKey || !e.newValue) return;
      try {
        state = { ...init, ...JSON.parse(e.newValue) };
        listeners.forEach((l) => l());
      } catch {
        // ignore corrupt storage
      }
    });
  return {
    get: () => state,
    set(patch) {
      const next = typeof patch === "function" ? patch(state) : patch;
      state = { ...state, ...next };
      if (persistKey) localStorage.setItem(persistKey, JSON.stringify(state));
      listeners.forEach((l) => l());
    },
    subscribe(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}

export function useStore<T extends object, S>(
  store: Store<T>,
  select: (s: T) => S,
): S {
  return useSyncExternalStore(store.subscribe, () => select(store.get()));
}
