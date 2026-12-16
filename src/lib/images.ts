import type { Attachment, Chat, Message } from "./bots";

// What the chats carry besides words: images, files and voice memos from the
// user. Each is kept once, by its id, in IndexedDB. Images are kept at the size the model sees.

const DB = "ownbot";
const STORE = "images";

// With at most 20 images in a request, 2000px stays inside the API's limits and
// small text in a full-screen capture is still readable.
const MAX_EDGE = 2000;
const MAX_PNG = 1024 * 1024;
export const MAX_IMAGES = 20;

export const isImage = (a: Attachment) => a.type.startsWith("image/");

/** Every attachment of these chats, those of waiting messages included. */
const attached = (chats: Chat[]) =>
  chats.flatMap((c) => [...c.messages, ...(c.queue ?? [])]).flatMap((m) => m.attachments ?? []);

/** What is known to be saved. */
const stored = new Set<string>();

let db: Promise<IDBDatabase> | undefined;
function open() {
  db ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return db;
}

async function run<T>(
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const tx = (await open()).transaction(STORE, mode);
  const req = fn(tx.objectStore(STORE));
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

/** A kept file, as it was saved. */
export const savedBlob = (id: string) => run<Blob | undefined>("readonly", (s) => s.get(id));

export async function saveBlob(id: string, blob: Blob) {
  await run("readwrite", (s) => s.put(blob, id));
  stored.add(id);
}

/** Keeps what was attached, so it is still there after a restart. */
export async function keepAttachment(a: Attachment) {
  if (isImage(a)) await loadImage(a);
  else if (a.url && !stored.has(a.id)) await saveBlob(a.id, await (await fetch(a.url)).blob());
}

/** The file behind an attachment, or null when it is gone. */
export async function attachmentBlob(a: Attachment): Promise<Blob | null> {
  if (isImage(a)) return loadImage(a);
  const saved = await savedBlob(a.id).catch(() => undefined);
  if (saved) return saved;
  return a.url ? fetch(a.url).then((r) => r.blob(), () => null) : null;
}

const toBlob = (c: HTMLCanvasElement, type: string) =>
  new Promise<Blob>((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error("no image"))), type, 0.85),
  );

/** Scales an image down and encodes it as PNG, or JPEG when that is too big. */
async function shrink(url: string): Promise<Blob> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const w = img.naturalWidth || 1000;
  const h = img.naturalHeight || 1000;
  const scale = Math.min(1, MAX_EDGE / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const png = await toBlob(canvas, "image/png");
  if (png.size <= MAX_PNG) return png;
  // JPEG has no transparency: put white behind instead of black.
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return toBlob(canvas, "image/jpeg");
}

const loading = new Map<string, Promise<Blob | null>>();

/** The image as the model gets it, saved the first time. Null when it can't be read. */
export function loadImage(a: Attachment): Promise<Blob | null> {
  let p = loading.get(a.id);
  if (!p) {
    p = (async () => {
      const saved = await run<Blob | undefined>("readonly", (s) => s.get(a.id)).catch(() => undefined);
      if (saved) {
        stored.add(a.id);
        return saved;
      }
      if (!a.url) return null;
      const blob = await shrink(a.url).catch(() => null);
      if (!blob) return null;
      try {
        await run("readwrite", (s) => s.put(blob, a.id));
        stored.add(a.id);
      } catch {
        // Not saved: the image still goes out, it just won't survive a restart.
      }
      return blob;
    })();
    loading.set(a.id, p);
  }
  return p;
}

export type ImageBlock = {
  type: "image";
  source: { type: "base64"; media_type: "image/png" | "image/jpeg"; data: string };
};

async function imageBlock(blob: Blob): Promise<ImageBlock> {
  const url = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
  return {
    type: "image",
    source: {
      type: "base64",
      media_type: blob.type as "image/png" | "image/jpeg",
      data: url.slice(url.indexOf(",") + 1),
    },
  };
}

/** The images of these messages ready to send, by attachment id. Only the
 * latest ones: older images stay in the chat by name. */
export async function imageBlocks(messages: Message[]): Promise<Map<string, ImageBlock>> {
  const out = new Map<string, ImageBlock>();
  await Promise.all(
    messages
      .flatMap((m) => m.attachments ?? [])
      .filter(isImage)
      .slice(-MAX_IMAGES)
      .map(async (a) => {
        const blob = await loadImage(a);
        if (blob) out.set(a.id, await imageBlock(blob));
      }),
  );
  return out;
}

/** Chats as they are saved: without the data kept here, and without blob:
 * addresses, which end with the app. */
export function withoutFileData(chat: Chat): Chat {
  return mapAttachments(chat, (a) =>
    a.url && (a.url.startsWith("blob:") || (isImage(a) && stored.has(a.id))) ? { ...a, url: undefined } : a,
  );
}

export function mapAttachments(c: Chat, fn: (a: Attachment) => Attachment): Chat {
  const map = <M extends { attachments?: Attachment[] }>(m: M): M =>
    m.attachments?.length ? { ...m, attachments: m.attachments.map(fn) } : m;
  return { ...c, messages: c.messages.map(map), ...(c.queue ? { queue: c.queue.map(map) } : {}) };
}

/** After a restart: gives saved images and voice memos an address to show
 * again. Returns the addresses by attachment. */
export async function restoreFiles(chats: Chat[]): Promise<Map<string, string | undefined>> {
  const urls = new Map<string, string | undefined>();
  await Promise.all(
    attached(chats)
      .filter((a) => !a.url && (isImage(a) || a.memo))
      .map(async (a) => {
        const blob = await attachmentBlob(a);
        if (blob) urls.set(a.id, URL.createObjectURL(blob));
      }),
  );
  return urls;
}

let known = new Set<string>();

/** Deletes the files that left the chats since the last call. Only those:
 * another window can have files this one doesn't know about. */
export async function pruneFiles(chats: Chat[]) {
  const now = new Set(attached(chats).map((a) => a.id));
  const gone = [...known].filter((id) => !now.has(id));
  known = now;
  for (const id of gone) await deleteBlob(id);
}

export async function deleteBlob(id: string) {
  await loading.get(id);
  await run("readwrite", (s) => s.delete(id));
  loading.delete(id);
  stored.delete(id);
}
