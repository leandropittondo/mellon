import { Dialog } from "@base-ui/react/dialog";
import {
  ArrowsOutSimpleIcon,
  BrowserIcon,
  DownloadSimpleIcon,
  FileIcon,
  FilePdfIcon,
  FileTextIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Attachment } from "../../lib/bots";
import { attachmentBlob, isImage } from "../../lib/images";
import { download, isPage } from "../../lib/library";
import { useTheme } from "../../lib/theme";
import { VoiceMemoCard } from "./VoiceMemo";

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

const isText = (a: Attachment) =>
  a.type.startsWith("text/") ||
  /\.(md|json|ts|tsx|js|py|csv|txt|yml|yaml|svg|ics)$/i.test(a.name);

export function fileKind(a: Attachment) {
  if (a.memo) return "Voice memo";
  if (a.type === "application/pdf") return "PDF";
  const ext = a.name.split(".").pop();
  return ext && ext !== a.name ? ext.toUpperCase() : "File";
}

function KindIcon({ a, size = 18 }: { a: Attachment; size?: number }) {
  if (a.type === "application/pdf") return <FilePdfIcon size={size} />;
  if (isPage(a)) return <BrowserIcon size={size} />;
  if (isText(a)) return <FileTextIcon size={size} />;
  return <FileIcon size={size} />;
}

/** Composer chip: 52px card with thumbnail or icon, name and size; pops in. */
export function AttachmentChip({
  a,
  onRemove,
  exiting,
}: {
  a: Attachment;
  onRemove: () => void;
  exiting?: boolean;
}) {
  return (
    <div
      className={`group relative flex h-[52px] w-[200px] shrink-0 items-center gap-2 rounded-xl bg-elevated p-1.5 pr-3 shadow-[0_0_0_0.5px_var(--c-border-2)] ${exiting ? "chip-exit" : "chip-pop"}`}
    >
      {isImage(a) && a.url ? (
        <img
          src={a.url}
          alt=""
          className="size-10 shrink-0 rounded-lg object-cover"
        />
      ) : (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-ink-secondary">
          <KindIcon a={a} />
        </span>
      )}
      <div className="flex min-w-0 flex-col">
        <span className="truncate text-x13 leading-[18px] text-ink">
          {a.name}
        </span>
        <span className="text-x13 leading-[18px] text-ink-tertiary">
          {fileKind(a)} · {formatBytes(a.size)}
        </span>
      </div>
      <button
        aria-label={`Remove ${a.name}`}
        onClick={onRemove}
        className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-ink text-on-ink opacity-0 shadow-[var(--shadow-control)] transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
      >
        <XIcon size={10} weight="bold" />
      </button>
    </div>
  );
}

/** Sent attachment: image frame or file card; opens the viewer. */
export function AttachmentCard({
  a,
  onOpen,
}: {
  a: Attachment;
  onOpen: () => void;
}) {
  if (a.memo && a.url) return <VoiceMemoCard a={a} />;
  if (isImage(a) && a.url) {
    return (
      <button
        onClick={onOpen}
        className="block overflow-hidden rounded-2xl shadow-[0_0_0_0.5px_var(--c-border-3)] transition-opacity hover:opacity-90"
      >
        <img
          src={a.url}
          alt={a.name}
          className="max-h-[260px] max-w-[320px] object-cover"
        />
      </button>
    );
  }
  return (
    <button
      onClick={onOpen}
      className="flex w-[260px] items-center gap-2.5 rounded-2xl bg-elevated p-2 pr-3 text-left shadow-[0_0_0_0.5px_var(--c-border-2)] transition-colors hover:bg-elevated-hover"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-ink-secondary">
        <KindIcon a={a} size={20} />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-x14 text-ink">{a.name}</span>
        <span className="text-x13 text-ink-tertiary">
          {fileKind(a)} · {formatBytes(a.size)}
        </span>
      </span>
    </button>
  );
}

// A page from a Bot runs on its own: it can't load or send anything, and can't
// reach the app.
const PAGE_RULES = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data:; form-action 'none'">`;

function PageFrame({ html, title, className, style, frame }: { html: string; title: string; className?: string; style?: React.CSSProperties; frame?: React.Ref<HTMLIFrameElement> }) {
  return <iframe ref={frame} sandbox="allow-scripts" srcDoc={`<!doctype html>${PAGE_RULES}${html.replace(/^\s*<!doctype[^>]*>/i, "")}`} title={title} className={className} style={style} />;
}

/** The file itself while it is on screen. Null when it is gone. */
function useContent(a: Attachment | null, kind: "text" | "url") {
  const [content, setContent] = useState<string | null>();
  useEffect(() => {
    setContent(undefined);
    if (!a) return;
    let url = "";
    let over = false;
    attachmentBlob(a)
      .catch(() => null)
      .then(async (blob) => {
        const value = !blob ? null : kind === "text" ? (await blob.text()).replace(/^\uFEFF/, "") : (url = URL.createObjectURL(blob));
        if (!over) setContent(value);
        else if (url) URL.revokeObjectURL(url);
      });
    return () => {
      over = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [a?.id, kind]);
  return content;
}

/** A chart the Bot made, right in the chat. */
export function ChartCard({ a, onOpen }: { a: Attachment; onOpen: () => void }) {
  const html = useContent(a, "text");
  const { theme } = useTheme();
  const [height, setHeight] = useState(340);
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const fit = (e: MessageEvent) => {
      const h = (e.data as { prontoHeight?: unknown } | null)?.prontoHeight;
      if (e.source === frame.current?.contentWindow && typeof h === "number") setHeight(Math.min(900, Math.max(120, h)));
    };
    window.addEventListener("message", fit);
    return () => window.removeEventListener("message", fit);
  }, []);
  if (html === null) return <AttachmentCard a={a} onOpen={onOpen} />;
  return (
    <div className="group relative w-full overflow-hidden rounded-2xl bg-elevated shadow-[0_0_0_0.5px_var(--c-border-2)]">
      {html && <PageFrame frame={frame} html={themed(html, theme)} title={a.name} className="block w-full border-0" style={{ height }} />}
      <div className="absolute top-2 right-2 flex opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
        <button aria-label="Open" title="Open" onClick={onOpen} className={CARD_BTN}>
          <ArrowsOutSimpleIcon size={14} />
        </button>
        <button aria-label="Save in Downloads" title="Save in Downloads" onClick={() => download(a)} className={CARD_BTN}>
          <DownloadSimpleIcon size={14} />
        </button>
      </div>
    </div>
  );
}
const CARD_BTN = "flex size-7 items-center justify-center rounded-full bg-elevated text-ink-tertiary transition-colors hover:text-ink";
const themed = (html: string, theme: string) => html.replace("<html>", `<html data-theme="${theme}">`);

/** Fullscreen viewer: images, PDFs (native viewer), pages and text files. */
export function FileViewer({
  a,
  onClose,
}: {
  a: Attachment | null;
  onClose: () => void;
}) {
  const page = !!a && isPage(a);
  const asUrl = !!a && !page && (isImage(a) || a.type === "application/pdf");
  const content = useContent(a && (page || asUrl || isText(a)) ? a : null, asUrl ? "url" : "text");
  const { theme } = useTheme();
  return (
    <Dialog.Root open={!!a} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="dialog-backdrop fixed inset-0 z-50 bg-[#000000e5]" />
        <Dialog.Popup className="dialog-popup fixed inset-0 z-50 flex flex-col outline-none">
          {a && (
            <>
              <div className="flex h-14 shrink-0 items-center gap-3 pr-4 pl-[84px] text-white" data-tauri-drag-region>
                <Dialog.Title className="m-0 min-w-0 flex-1 truncate text-x15 font-medium">
                  {a.name}
                </Dialog.Title>
                <span className="text-x13 text-white/60">
                  {formatBytes(a.size)}
                </span>
                <button
                  onClick={() => download(a)}
                  aria-label="Save in Downloads"
                  title="Save in Downloads"
                  className="flex size-9 items-center justify-center rounded-full text-white/80 transition-colors outline-none hover:bg-white/10 hover:text-white focus-visible:bg-white/10"
                >
                  <DownloadSimpleIcon size={18} />
                </button>
                <Dialog.Close
                  aria-label="Close"
                  className="flex size-9 items-center justify-center rounded-full text-white/80 transition-colors outline-none hover:bg-white/10 hover:text-white focus-visible:bg-white/10"
                >
                  <XIcon size={18} />
                </Dialog.Close>
              </div>
              <div
                className="flex min-h-0 flex-1 items-center justify-center p-6 pt-0"
                onClick={(e) => e.target === e.currentTarget && onClose()}
              >
                {content && isImage(a) ? (
                  <img
                    src={content}
                    alt={a.name}
                    className="max-h-full max-w-full rounded-lg object-contain"
                  />
                ) : content && asUrl ? (
                  <iframe
                    src={content}
                    title={a.name}
                    className="h-full w-full max-w-[960px] rounded-lg bg-white"
                  />
                ) : content && page ? (
                  <PageFrame html={themed(content, theme)} title={a.name} className="h-full w-full max-w-[1100px] rounded-lg border-0 bg-white" />
                ) : typeof content === "string" && /\.md$/i.test(a.name) ? (
                  <div className="prose-chat selectable h-full w-full max-w-[820px] overflow-auto rounded-lg bg-elevated px-10 py-8 text-ink">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{content.slice(0, 400_000)}</ReactMarkdown>
                  </div>
                ) : typeof content === "string" ? (
                  <pre className="selectable m-0 h-full w-full max-w-[960px] overflow-auto rounded-lg bg-[#161616] p-5 font-mono text-x13 text-[#e5e5e5]">
                    {content.slice(0, 200_000)}
                  </pre>
                ) : (
                  <div className="flex flex-col items-center gap-2 text-white/70">
                    <FileIcon size={48} />
                    <span className="text-x14">
                      {content === null ? "This file is no longer on this computer" : asUrl || page || isText(a) ? "" : "No preview available"}
                    </span>
                  </div>
                )}
              </div>
            </>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
