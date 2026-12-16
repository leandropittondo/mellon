import type { Attachment } from "./bots";
import { createCollection } from "./db";
import { attachmentBlob, deleteBlob, saveBlob } from "./images";
import { call, isTauri } from "./tauri";
import { toast } from "../components/ui/Toast";

// Files the Bots made. They stay here when their chat is deleted. The file
// itself is kept with the attachments, under the same id.

export type LibraryItem = {
  id: string;
  botId: string;
  chatId: string;
  name: string;
  type: string;
  size: number;
  createdAt: number;
  starred?: boolean;
};

export const library = createCollection<LibraryItem>("library");

const TYPES: Record<string, string> = {
  html: "text/html",
  svg: "image/svg+xml",
  md: "text/markdown",
  csv: "text/csv",
  json: "application/json",
  ics: "text/calendar",
  txt: "text/plain",
};
/** Kinds of file a Bot can write, all of them text. */
export const FILE_TYPES = Object.keys(TYPES);

export async function addToLibrary(botId: string, chatId: string, name: string, content: string): Promise<Attachment> {
  const ext = name.split(".").pop()!.toLowerCase();
  const type = TYPES[ext] ?? "text/plain";
  // Excel needs the mark to read accents in a CSV.
  const blob = new Blob([ext === "csv" ? `﻿${content}` : content], { type });
  const a: Attachment = { id: crypto.randomUUID(), name, size: blob.size, type };
  await saveBlob(a.id, blob);
  library.add({ ...a, botId, chatId, type, createdAt: Date.now() });
  return a;
}

export async function removeFromLibrary(id: string) {
  library.remove(id);
  await deleteBlob(id).catch(() => {});
}

export const isPage = (a: { name: string }) => /\.html?$/i.test(a.name);

/** Saves a copy in Downloads. */
export async function download(a: Attachment) {
  try {
    const blob = await attachmentBlob(a);
    if (!blob) throw new Error("The file is no longer on this computer");
    if (!isTauri) {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = a.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
      return;
    }
    const data = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve((r.result as string).split(",")[1] ?? "");
      r.onerror = () => reject(r.error);
      r.readAsDataURL(blob);
    });
    const path = await call<string>("save_download", { name: a.name, data });
    toast("Saved in Downloads", {
      type: "success",
      description: path.split("/").pop(),
      action: {
        label: "Show in Finder",
        onClick: () => import("@tauri-apps/plugin-opener").then((m) => m.revealItemInDir(path)),
      },
    });
  } catch (e) {
    toast("Couldn't save the file", { type: "error", description: e instanceof Error ? e.message : String(e) });
  }
}
