import { toast } from "../components/ui/Toast";
import { createStore, useStore } from "./store";
import { call, isTauri } from "./tauri";

// Collections of documents kept in the database: SQLite in the app (db.rs),
// IndexedDB in the browser preview. All of a collection is in memory, so
// reading is immediate; changes are saved as they happen, one document at a
// time, and reach the other windows.

type Put = [id: string, json: string][];
type Backend = {
  load: (collection: string, ids?: string[]) => Promise<string[]>;
  write: (collection: string, put: Put, del: string[]) => Promise<void>;
};

const sqlite: Backend = {
  load: (collection, ids) => call("db_load", { collection, ids: ids ?? null }),
  write: (collection, put, del) => call("db_write", { collection, put, delete: del }),
};

let idb: Promise<IDBDatabase> | undefined;
const preview: Backend = {
  async load(collection, ids) {
    const all = await docs("readonly", (s) => s.getAll(IDBKeyRange.bound([collection], [collection, []])));
    return (all as { seq: number; id: string; json: string }[])
      .filter((d) => !ids || ids.includes(d.id))
      .sort((a, b) => a.seq - b.seq)
      .map((d) => d.json);
  },
  async write(collection, put, del) {
    for (const [id, json] of put) {
      const old = (await docs("readonly", (s) => s.get([collection, id]))) as { seq: number } | undefined;
      await docs("readwrite", (s) => s.put({ id, json, seq: old?.seq ?? Date.now() + Math.random() }, [collection, id]));
    }
    for (const id of del) await docs("readwrite", (s) => s.delete([collection, id]));
    channel.postMessage({ collection, ids: [...put.map(([id]) => id), ...del], from: "" });
  },
};
async function docs<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  idb ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("pronto-docs", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("docs");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const tx = (await idb).transaction("docs", mode);
  const req = fn(tx.objectStore("docs"));
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
const channel = new BroadcastChannel("pronto:db");

const backend = isTauri ? sqlite : preview;

type Change = { collection: string; ids: string[]; from: string };
const watchers = new Map<string, (ids: string[]) => void>();

/** Listens to what the other windows save. */
async function watch() {
  const onChange = (c: Change) => watchers.get(c.collection)?.(c.ids);
  if (!isTauri) {
    channel.onmessage = (e) => onChange(e.data as Change);
    return;
  }
  const [{ listen }, { getCurrentWindow }] = await Promise.all([
    import("@tauri-apps/api/event"),
    import("@tauri-apps/api/window"),
  ]);
  const me = getCurrentWindow().label;
  await listen<Change>("db:changed", (e) => e.payload.from !== me && onChange(e.payload));
}
let watching: Promise<void> | undefined;

let warned = 0;
function cannotSave(e: unknown) {
  console.error("Could not save", e);
  if (Date.now() - warned < 60_000) return;
  warned = Date.now();
  toast("Couldn't save your latest changes", {
    type: "error",
    description: `They stay here until you close Pronto. ${e instanceof Error ? e.message : String(e)}`,
  });
}

export type Collection<T extends { id: string }> = ReturnType<typeof createCollection<T>>;

export function createCollection<T extends { id: string }>(
  name: string,
  {
    toDisk = (x) => x,
    fromDisk = (x) => x,
    keep = () => false,
  }: {
    /** What is saved of a document, when not all of it. */
    toDisk?: (x: T) => T;
    /** Puts right a document as it comes from the database. */
    fromDisk?: (x: T) => T;
    /** Documents another window can't change right now. */
    keep?: (id: string) => boolean;
  } = {},
) {
  const store = createStore({ items: [] as T[] });
  const dirty = new Set<string>();
  let saving: Promise<void> | undefined;

  async function save() {
    // One tick later, so changes made together are saved together.
    await Promise.resolve();
    while (dirty.size) {
      const ids = [...dirty];
      dirty.clear();
      const byId = new Map(store.get().items.map((x) => [x.id, x]));
      const put: Put = [];
      const del: string[] = [];
      for (const id of ids) {
        const x = byId.get(id);
        if (x) put.push([id, JSON.stringify(toDisk(x))]);
        else del.push(id);
      }
      try {
        await backend.write(name, put, del);
      } catch (e) {
        // Tried again with the next change.
        ids.forEach((id) => dirty.add(id));
        cannotSave(e);
        return;
      }
    }
  }

  function touch(ids: string[]) {
    ids.forEach((id) => dirty.add(id));
    saving ??= save().finally(() => (saving = undefined));
  }

  const c = {
    store,
    all: () => store.get().items,
    get: (id: string | undefined) => store.get().items.find((x) => x.id === id),

    async load() {
      watching ??= watch();
      await watching;
      watchers.set(name, async (changed) => {
        const ids = changed.filter((id) => !keep(id) && !dirty.has(id));
        if (!ids.length) return;
        const fresh = (await backend.load(name, ids)).map((j) => JSON.parse(j) as T);
        store.set((s) => {
          const now = new Map(fresh.map((x) => [x.id, x]));
          const items = s.items.flatMap((x) => {
            if (!ids.includes(x.id)) return [x];
            const next = now.get(x.id);
            now.delete(x.id);
            return next ? [next] : [];
          });
          return { items: [...items, ...now.values()] };
        });
      });
      const items = (await backend.load(name)).map((j) => fromDisk(JSON.parse(j) as T));
      store.set({ items });
    },

    add(...items: T[]) {
      store.set((s) => ({ items: [...s.items, ...items] }));
      touch(items.map((x) => x.id));
    },
    /** With `save` off the change is only in memory, for what changes many
     * times a second. */
    update(id: string | undefined, change: Partial<T> | ((x: T) => T), save = true) {
      if (!id) return;
      store.set((s) => ({
        items: s.items.map((x) => (x.id === id ? (typeof change === "function" ? change(x) : { ...x, ...change }) : x)),
      }));
      if (save) touch([id]);
    },
    remove(...ids: string[]) {
      store.set((s) => ({ items: s.items.filter((x) => !ids.includes(x.id)) }));
      touch(ids);
    },
    /** Waits for what is being saved. False when something couldn't be. */
    async saved() {
      await saving;
      return dirty.size === 0;
    },
    /** What is in the database now, for checking. */
    stored: async () => (await backend.load(name)).map((j) => JSON.parse(j) as T),
  };
  return c;
}

export function useCollection<T extends { id: string }>(c: { store: ReturnType<typeof createStore<{ items: T[] }>> }) {
  return useStore(c.store, (s) => s.items);
}
