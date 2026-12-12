import { Dialog } from "@base-ui/react/dialog";
import {
  DownloadSimpleIcon,
  FileIcon,
  FilePdfIcon,
  FileTextIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import type { Attachment } from "../../lib/bots";
import { VoiceMemoCard } from "./VoiceMemo";

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

const isImage = (a: Attachment) => a.type.startsWith("image/");
const isText = (a: Attachment) =>
  a.type.startsWith("text/") ||
  /\.(md|json|ts|tsx|js|py|csv|txt|yml|yaml)$/i.test(a.name);

export function fileKind(a: Attachment) {
  if (a.memo) return "Voice memo";
  if (a.type === "application/pdf") return "PDF";
  const ext = a.name.split(".").pop();
  return ext && ext !== a.name ? ext.toUpperCase() : "File";
}

function KindIcon({ a, size = 18 }: { a: Attachment; size?: number }) {
  if (a.type === "application/pdf") return <FilePdfIcon size={size} />;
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

/** Fullscreen viewer: images, PDFs (native viewer) and text files. */
export function FileViewer({
  a,
  onClose,
}: {
  a: Attachment | null;
  onClose: () => void;
}) {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    setText(null);
    if (a?.url && isText(a))
      fetch(a.url)
        .then((r) => r.text())
        .then((t) => setText(t.slice(0, 200_000)));
  }, [a]);
  return (
    <Dialog.Root open={!!a} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="dialog-backdrop fixed inset-0 z-50 bg-[#000000e5]" />
        <Dialog.Popup className="dialog-popup fixed inset-0 z-50 flex flex-col outline-none">
          {a && (
            <>
              <div className="flex h-14 shrink-0 items-center gap-3 px-4 text-white">
                <Dialog.Title className="m-0 min-w-0 flex-1 truncate text-x15 font-medium">
                  {a.name}
                </Dialog.Title>
                <span className="text-x13 text-white/60">
                  {formatBytes(a.size)}
                </span>
                {a.url && (
                  <a
                    href={a.url}
                    download={a.name}
                    aria-label="Download"
                    className="flex size-9 items-center justify-center rounded-full text-white/80 transition-colors outline-none hover:bg-white/10 hover:text-white focus-visible:bg-white/10"
                  >
                    <DownloadSimpleIcon size={18} />
                  </a>
                )}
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
                {isImage(a) && a.url ? (
                  <img
                    src={a.url}
                    alt={a.name}
                    className="max-h-full max-w-full rounded-lg object-contain"
                  />
                ) : a.type === "application/pdf" && a.url ? (
                  <iframe
                    src={a.url}
                    title={a.name}
                    className="h-full w-full max-w-[960px] rounded-lg bg-white"
                  />
                ) : text !== null ? (
                  <pre className="selectable m-0 h-full w-full max-w-[960px] overflow-auto rounded-lg bg-[#161616] p-5 font-mono text-x13 text-[#e5e5e5]">
                    {text}
                  </pre>
                ) : (
                  <div className="flex flex-col items-center gap-2 text-white/70">
                    <FileIcon size={48} />
                    <span className="text-x14">No preview available</span>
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
