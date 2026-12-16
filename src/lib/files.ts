import { strFromU8, unzipSync } from "fflate";
import type { Attachment, Message } from "./bots";
import { attachmentBlob, type ImageBlock, imageBlock, isImage } from "./images";

// What the model gets from a file: its words, or pictures of its pages when it
// is a scan. Everything is read here, on this computer.

/** How much of one file goes with the message; the Bot reads on with a tool. */
const INLINE = 30_000;
const INLINE_ALL = 80_000;
const MAX_TEXT = 2_000_000;
/** With at most 20 images in a request, 2000px stays inside the API's limits. */
export const MAX_IMAGES = 20;
const SCAN_PAGES = 8;

export type Read = { text: string; pages?: ImageBlock[]; error?: undefined } | { error: string };

const cache = new Map<string, Promise<Read>>();

export function readAttachment(a: Attachment): Promise<Read> {
  let p = cache.get(a.id);
  if (!p) {
    p = read(a).catch((e) => {
      console.warn("Could not read", a.name, e);
      return { error: /password/i.test(String(e)) ? "it is protected with a password" : "it is damaged or not what its name says" };
    });
    cache.set(a.id, p);
  }
  return p;
}

async function read(a: Attachment): Promise<Read> {
  if (a.memo) return { error: "it is a recording; its words are in the message" };
  const blob = await attachmentBlob(a);
  if (!blob) return { error: "it is no longer on this computer" };
  const ext = a.name.split(".").pop()?.toLowerCase() ?? "";
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (a.type === "application/pdf" || ext === "pdf") return pdf(bytes);
  if (["xlsx", "xlsm", "docx", "pptx"].includes(ext)) {
    const zip = unzipSync(bytes, { filter: (f) => /\.(xml|rels)$/.test(f.name) && f.originalSize < 80_000_000 });
    const text = ext === "docx" ? docx(zip) : ext === "pptx" ? pptx(zip) : xlsx(zip);
    return { text: text.slice(0, MAX_TEXT) };
  }
  if (["xls", "doc", "ppt"].includes(ext)) return { error: `the old .${ext} format can't be read; saving it as .${ext}x works` };
  if (bytes.subarray(0, 8000).includes(0)) return { error: "this kind of file can't be read" };
  let text = new TextDecoder("utf-8").decode(bytes);
  if (text.includes("�")) text = new TextDecoder("windows-1252").decode(bytes);
  return { text: text.slice(0, MAX_TEXT) };
}

async function pdf(data: Uint8Array): Promise<Read> {
  const [lib, { default: worker }] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]);
  lib.GlobalWorkerOptions.workerSrc = worker;
  const task = lib.getDocument({ data });
  const doc = await task.promise;
  try {
    const out: string[] = [];
    let length = 0;
    for (let n = 1; n <= doc.numPages && length < MAX_TEXT; n++) {
      const page = await doc.getPage(n);
      const { items } = await page.getTextContent();
      const text = items
        .map((i) => ("str" in i ? i.str + (i.hasEOL ? "\n" : "") : ""))
        .join("")
        .trim();
      length += text.length;
      out.push(`[Page ${n} of ${doc.numPages}]\n${text}`);
      page.cleanup();
    }
    if (length >= 20 * Math.min(doc.numPages, 50)) return { text: out.join("\n\n") };
    // Barely any words: a scan. The model looks at the pages instead.
    const pages: ImageBlock[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, SCAN_PAGES); n++) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(3, 1600 / Math.max(base.width, base.height)) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport }).promise;
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.8));
      if (blob) pages.push(await imageBlock(blob));
    }
    const all = doc.numPages <= SCAN_PAGES;
    return { text: `A scan of ${doc.numPages} pages, shown as images${all ? "" : `; only the first ${SCAN_PAGES} are included`}.`, pages };
  } finally {
    await task.destroy();
  }
}

// Office files are zipped XML.

type Zip = Record<string, Uint8Array>;
const xml = (zip: Zip, path: string) =>
  zip[path] ? new DOMParser().parseFromString(strFromU8(zip[path]), "application/xml") : null;
const tags = (node: Document | Element, name: string) => Array.from(node.getElementsByTagNameNS("*", name));
const attr = (e: Element, name: string) =>
  Array.from(e.attributes).find((a) => a.localName === name)?.value ?? "";

function docx(zip: Zip): string {
  const doc = xml(zip, "word/document.xml");
  if (!doc) throw new Error("no document");
  const line = (p: Element) =>
    Array.from(p.getElementsByTagNameNS("*", "*"))
      .map((e) => (e.localName === "t" ? e.textContent : e.localName === "tab" && e.parentElement?.localName === "r" ? "\t" : e.localName === "br" ? "\n" : ""))
      .join("");
  const out: string[] = [];
  const walk = (parent: Element) => {
    for (const e of Array.from(parent.children)) {
      if (e.localName === "p") out.push(line(e));
      else if (e.localName === "tbl")
        for (const row of tags(e, "tr")) out.push(tags(row, "tc").map((c) => tags(c, "p").map(line).join(" ")).join(" | "));
      else walk(e);
    }
  };
  walk(doc.documentElement);
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function pptx(zip: Zip): string {
  const n = (p: string) => Number(p.match(/(\d+)\.xml$/)?.[1]);
  return Object.keys(zip)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))
    .sort((a, b) => n(a) - n(b))
    .map((p, i) => {
      const lines = tags(xml(zip, p)!, "p").map((x) => tags(x, "t").map((t) => t.textContent).join(""));
      return `[Slide ${i + 1}]\n${lines.filter(Boolean).join("\n")}`;
    })
    .join("\n\n");
}

const BUILT_IN_DATES = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);

function xlsx(zip: Zip): string {
  const strings = tags(xml(zip, "xl/sharedStrings.xml") ?? document.implementation.createDocument(null, "x"), "si").map((si) =>
    tags(si, "t")
      // Pronunciation guides are not part of the cell.
      .filter((t) => t.parentElement?.localName !== "rPh")
      .map((t) => t.textContent)
      .join(""),
  );
  // Dates are numbers with a date format, so the formats tell them apart.
  const styles = xml(zip, "xl/styles.xml");
  const custom = new Map(
    (styles ? tags(styles, "numFmt") : []).map((f) => [attr(f, "numFmtId"), attr(f, "formatCode").replace(/"[^"]*"|\[[^\]]*\]|\\./g, "")]),
  );
  const isDate = (styles ? tags(styles, "cellXfs") : [])
    .flatMap((x) => tags(x, "xf"))
    .map((x) => {
      const id = attr(x, "numFmtId");
      return BUILT_IN_DATES.has(Number(id)) || /[dmyhs]/i.test((custom.get(id) ?? "").replace(/general/i, ""));
    });
  const book = xml(zip, "xl/workbook.xml");
  if (!book) throw new Error("no workbook");
  const from1904 = tags(book, "workbookPr").some((p) => /^(1|true)$/.test(attr(p, "date1904")));
  const date = (serial: number) => {
    const d = new Date(Math.round((serial - (from1904 ? 24107 : 25569)) * 86_400) * 1000);
    if (Number.isNaN(d.getTime())) return String(serial);
    const iso = d.toISOString();
    if (serial < 1) return iso.slice(11, 16);
    return serial % 1 ? iso.slice(0, 16).replace("T", " ") : iso.slice(0, 10);
  };
  const rels = new Map(tags(xml(zip, "xl/_rels/workbook.xml.rels")!, "Relationship").map((r) => [attr(r, "Id"), attr(r, "Target")]));

  return tags(book, "sheet")
    .map((sheet) => {
      const target = rels.get(sheet.getAttribute("r:id") ?? "") ?? "";
      const doc = xml(zip, target.startsWith("/") ? target.slice(1) : `xl/${target}`);
      if (!doc) return "";
      const rows = tags(doc, "row").map((row) => {
        const cells: string[] = [];
        for (const c of tags(row, "c")) {
          const col = [...(attr(c, "r").match(/^[A-Z]+/)?.[0] ?? "")].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0);
          const at = col ? col - 1 : cells.length;
          if (at > 500) continue;
          while (cells.length < at) cells.push("");
          const v = tags(c, "v")[0]?.textContent ?? "";
          const type = attr(c, "t");
          const value =
            type === "s"
              ? (strings[Number(v)] ?? "")
              : type === "inlineStr"
                ? tags(c, "t").map((t) => t.textContent).join("")
                : type === "b"
                  ? v === "1" ? "TRUE" : "FALSE"
                  : v && !type.startsWith("e") && type !== "str" && isDate[Number(attr(c, "s") || 0)]
                    ? date(Number(v))
                    : v;
          cells.push(/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
        }
        return cells.join(",");
      });
      return `[Sheet: ${attr(sheet, "name")}]\n${rows.filter((r) => /[^,]/.test(r)).join("\n")}`;
    })
    .filter(Boolean)
    .join("\n\n");
}

/** What the model gets with each message: images by attachment, and the files
 * as text. Only the latest images: older ones stay in the chat by name. */
export type Seen = { images: Map<string, ImageBlock[]>; texts: Map<string, string>; full: boolean };

export async function seenIn(messages: Message[]): Promise<Seen> {
  const images = new Map<string, ImageBlock[]>();
  const texts = new Map<string, string>();
  let room = MAX_IMAGES;
  let full = false;
  // From the newest, which get the room there is.
  for (const a of messages.flatMap((m) => (m.role === "user" ? (m.attachments ?? []) : [])).reverse()) {
    if (isImage(a)) {
      if (room <= 0) full = true;
      else {
        const blob = await attachmentBlob(a);
        if (!blob) continue;
        images.set(a.id, [await imageBlock(blob)]);
        room--;
      }
      continue;
    }
    if (a.memo) continue;
    const r = await readAttachment(a);
    if (r.error !== undefined) {
      texts.set(a.id, `[${a.name} could not be read: ${r.error}.]`);
      continue;
    }
    if (r.pages) {
      if (r.pages.length > room) full = true;
      else {
        images.set(a.id, r.pages);
        room -= r.pages.length;
      }
    }
    texts.set(a.id, r.text);
  }
  return { images, texts, full };
}

/** The files of one message, as they go to the model. */
export function fileText(m: Message, seen: Seen): string {
  let room = INLINE_ALL;
  return (m.attachments ?? [])
    .flatMap((a) => {
      const text = seen.texts.get(a.id);
      if (text === undefined) return [];
      const part = text.slice(0, Math.max(0, Math.min(INLINE, room)));
      room -= part.length;
      const rest = part.length < text.length ? `\n[Cut here. Read on with read_file, from character ${part.length} of ${text.length}.]` : "";
      return [`<attached_file name=${JSON.stringify(a.name)}>\n${part}${rest}\n</attached_file>`];
    })
    .join("\n\n");
}
