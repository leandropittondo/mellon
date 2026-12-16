import { useEffect, useRef, useState } from "react";
import { HOME_BOTTOM } from "./Home";
import { AnimatePresence, motion } from "motion/react";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import { splitBlock } from "@tiptap/pm/commands";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import { Menu } from "@base-ui/react/menu";
import {
  ArrowUpIcon,
  MicrophoneIcon,
  PaperclipIcon,
  PlusIcon,
  StopIcon,
  XIcon,
  ArrowBendUpLeftIcon,
} from "@phosphor-icons/react";
import { preview, type Attachment, type Bot, type Message, type QueuedMessage } from "../lib/bots";
import { AttachmentChip } from "./chat/Attachments";
import { ui, prefs } from "../lib/app";
import { DictationBar } from "./chat/Dictation";
import { getMascot, setMascot, useMascotWhile } from "../lib/mascot";
import { toast } from "./ui/Toast";

const MAX_FILE = 25 * 1024 * 1024;
const REPLY_H = 30;
const CHIPS_H = 64;

export function filesToAttachments(files: FileList | File[]): Attachment[] {
  const out: Attachment[] = [];
  for (const f of Array.from(files)) {
    if (f.size > MAX_FILE) {
      toast("File too large", {
        type: "error",
        description: `${f.name} is over 25 MB`,
      });
      continue;
    }
    out.push({
      id: crypto.randomUUID(),
      name: f.name || "Pasted image",
      size: f.size,
      type: f.type || "application/octet-stream",
      url: URL.createObjectURL(f),
    });
  }
  return out;
}

// Geometry: 44px compact pill, 28px controls
// inset 8px, expanded frame = 10px top pad + text + 46px action row.
const COMPACT_HEIGHT = 44;
const LINE_HEIGHT = 20;
const MAX_TEXT_HEIGHT = LINE_HEIGHT * 6;
const EXPAND_AT_PX = 39;
const PAD_TOP_COMPACT = (COMPACT_HEIGHT - LINE_HEIGHT) / 2;
const PAD_START_COMPACT = 8 + 28 + 8;
const PAD_END_COMPACT = 8 + 28 + 8 + 28 + 8;

/** When the composer last changed and whether it is empty, for app shortcuts
 * that only act on an empty composer (Tab to switch Bots, Delete). */
export const composerEdit = { at: 0, empty: true };

type Props = {
  bot: Bot;
  /** Rest mid-window on the home screen. */
  home?: boolean;
  busy: boolean;
  /** Another window is replying in this chat. */
  elsewhere?: boolean;
  /** Messages that wait for the reply in progress. */
  queue?: QueuedMessage[];
  /** They wait for the person to let them go. */
  held?: boolean;
  onUnqueue: (id: string) => void;
  onContinue: () => void;
  onSend: (text: string, attachments: Attachment[]) => void;
  onStop: () => void;
  replyTo?: Message | null;
  onCancelReply?: () => void;
};

// Expands on a newline or wrap; once expanded it stays until the field is empty.
function nextExpanded(
  wasExpanded: boolean,
  editor: Editor,
  textHeight: number,
) {
  const hasNewline =
    editor.state.doc.childCount > 1 || editor.getText().includes("\n");
  if (hasNewline || textHeight >= EXPAND_AT_PX) return true;
  return wasExpanded ? !editor.isEmpty : false;
}

export function Composer({
  bot,
  home = false,
  busy,
  onSend,
  onStop,
  replyTo,
  onCancelReply,
  elsewhere = false,
  queue = [],
  held = false,
  onUnqueue,
  onContinue,
}: Props) {
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [dictating, setDictating] = useState(false);
  useMascotWhile(bot.id, "dictating", dictating);
  const [exiting, setExiting] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const attRef = useRef(attachments);
  attRef.current = attachments;

  function addFiles(files: FileList | File[]) {
    const next = filesToAttachments(files);
    if (next.length) {
      setAttachments((a) => [...a, ...next]);
      // The Bot takes the files in, unless it is busy with a reply.
      if (["idle", "uploading", "receiving"].includes(getMascot(bot.id))) setMascot(bot.id, "receiving", 1500);
    }
    editorRef.current?.commands.focus("end");
  }

  function removeAttachment(id: string) {
    setExiting((e) => [...e, id]);
    setTimeout(() => {
      setAttachments((a) => a.filter((x) => x.id !== id));
      setExiting((e) => e.filter((x) => x !== id));
    }, 200);
  }

  useEffect(() => {
    const onFiles = (e: Event) => addFiles((e as CustomEvent<File[]>).detail);
    window.addEventListener("ownbot:files", onFiles);
    return () => window.removeEventListener("ownbot:files", onFiles);
  });

  useEffect(() => {
    if (replyTo) editor?.commands.focus("end");
  }, [replyTo]);
  const [hasText, setHasText] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [textHeight, setTextHeight] = useState(LINE_HEIGHT);
  // Height animates only on the compact -> expanded switch; line growth snaps.
  const [snapHeight, setSnapHeight] = useState(false);
  const measureRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<Editor | null>(null);
  const stateRef = useRef({ busy, elsewhere, onSend, onStop, replyTo, onCancelReply, expanded });
  stateRef.current = { busy, elsewhere, onSend, onStop, replyTo, onCancelReply, expanded };

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          heading: false,
          codeBlock: false,
          horizontalRule: false,
          blockquote: false,
        }),
        Placeholder.configure({ placeholder: `Message ${bot.name}` }),
      ],
      editorProps: {
        handlePaste: (_view, event) => {
          const files = Array.from(event.clipboardData?.files ?? []);
          if (!files.length) return false;
          addFiles(files);
          return true;
        },
        handleKeyDown: (view, event) => {
          if (event.key === "Enter" && !event.isComposing) {
            // Settings can move sending to Command Return, leaving Return for new lines.
            const sends = prefs.get().cmdEnter ? event.metaKey || event.ctrlKey : !event.shiftKey;
            if (!sends) {
              // A new line is a new paragraph, not a hard break: WebKit draws a
              // doubled caret, a moment late, after a trailing <br>.
              event.preventDefault();
              return splitBlock(view.state, view.dispatch);
            }
            event.preventDefault();
            submit();
            return true;
          }
          if (event.key === "Escape") {
            const { busy, onStop, replyTo, onCancelReply } = stateRef.current;
            if (busy) onStop();
            else if (replyTo) onCancelReply?.();
            else return false;
            return true;
          }
          return false;
        },
      },
      onUpdate: ({ editor }) => sync(editor),
    },
    [bot.id],
  );
  editorRef.current = editor;

  // App-level shortcuts reach the composer as window events.
  useEffect(() => {
    const focus = () => {
      const picked = window.getSelection()?.toString().trim();
      const inside = editor?.view.dom.contains(window.getSelection()?.anchorNode ?? null);
      if (picked && !inside) editor?.chain().focus("end").insertContent(picked).run();
      else editor?.commands.focus("end");
    };
    const dictate = () => setDictating((d) => !d);
    // A suggestion fills the field and leaves the cursor at the end to edit.
    const prefill = (e: Event) => {
      const text = (e as CustomEvent<string>).detail;
      editor?.chain().setContent(`<p>${text}</p>`, { emitUpdate: true }).focus("end").run();
    };
    window.addEventListener("ownbot:focus-composer", focus);
    window.addEventListener("ownbot:dictate", dictate);
    window.addEventListener("ownbot:prefill", prefill);
    return () => {
      window.removeEventListener("ownbot:focus-composer", focus);
      window.removeEventListener("ownbot:dictate", dictate);
      window.removeEventListener("ownbot:prefill", prefill);
    };
  }, [editor]);

  function sync(ed: Editor) {
    composerEdit.at = Date.now();
    composerEdit.empty = ed.isEmpty || !ed.getText().trim();
    setHasText(!ed.isEmpty && ed.getText().trim().length > 0);
    // Measure in the expanded width so wrapping decides expansion, not the compact width.
    const mirror = measureRef.current;
    if (mirror) {
      // Empty lines and trailing hard breaks have no height without a placeholder glyph.
      mirror.innerHTML = ed
        .getHTML()
        .replace(/<p><\/p>/g, "<p>\u200b</p>")
        .replace(/<br>(<\/p>)/g, "<br>\u200b$1");
    }
    const h = mirror?.scrollHeight ?? LINE_HEIGHT;
    const was = stateRef.current.expanded;
    const next = nextExpanded(was, ed, h);
    setSnapHeight(was && next);
    setExpanded(next);
    setTextHeight(Math.min(MAX_TEXT_HEIGHT, Math.max(LINE_HEIGHT, h)));
  }

  function submit() {
    const { elsewhere, onSend } = stateRef.current;
    // Key handlers keep the submit from the editor's first render, so read the
    // live editor from a ref instead of the closure.
    const editor = editorRef.current;
    const text = editor?.getText({ blockSeparator: "\n" }).trim() ?? "";
    const atts = attRef.current;
    if (!text && !atts.length) return;
    if (elsewhere) {
      toast(`${bot.name} is replying in its own window`);
      return;
    }
    onSend(text, atts);
    setAttachments([]);
    editor?.commands.clearContent(true);
  }

  const hasAtt = attachments.length > 0;
  const topH = (replyTo ? REPLY_H : 0) + (hasAtt ? CHIPS_H : 0);
  const isExpanded = expanded || topH > 0;
  // While a reply is on its way, a message can still go: it waits its turn.
  const canSend = hasText || hasAtt;
  const stops = busy && !canSend;
  const height = isExpanded ? 10 + topH + textHeight + 46 : COMPACT_HEIGHT;

  return (
    // On the home screen the composer rests mid-window and glides down once
    // the conversation starts.
    <div
      className="composer-dock pointer-events-none absolute inset-x-0 px-6 pb-4"
      style={{ bottom: home ? HOME_BOTTOM : "0%" }}
    >
      {queue.length > 0 && <Queue items={queue} held={held} onRemove={onUnqueue} onContinue={onContinue} />}
      <div
        className="composer-frame pointer-events-auto relative mx-auto max-w-[768px]"
        data-snap={snapHeight ? "height" : undefined}
        onMouseDown={(e) => {
          const t = e.target as HTMLElement;
          if (t.closest("button, .ProseMirror")) return;
          e.preventDefault();
          editor?.commands.focus("end");
        }}
        style={{ height, borderRadius: isExpanded ? 18 : 22 }}
      >
        <div
          className="composer-pad absolute inset-0 flex flex-col"
          style={
            isExpanded
              ? { padding: `${10 + topH}px 12px 46px 12px` }
              : {
                  padding: `${PAD_TOP_COMPACT}px ${PAD_END_COMPACT}px 0 ${PAD_START_COMPACT}px`,
                }
          }
        >
          <div
            className="composer-scroll selectable min-h-0 flex-1 text-x14 leading-[20px]"
            style={{
              overflowY: textHeight >= MAX_TEXT_HEIGHT ? "auto" : "hidden",
            }}
          >
            <EditorContent editor={editor} />
          </div>
        </div>

        {(replyTo || hasAtt) && (
          <div className="absolute inset-x-0 top-0 flex flex-col">
            {replyTo && (
              <div
                className="bubble-in mx-3 mt-2 flex h-[26px] items-center gap-1.5 rounded-lg bg-secondary pr-1 pl-2 text-x13 text-ink-secondary"
                style={{ ["--origin" as string]: "left" }}
              >
                <ArrowBendUpLeftIcon size={12} className="shrink-0" />
                <span className="min-w-0 flex-1 truncate">
                  Replying to {replyTo.role === "user" ? "yourself" : bot.name}:{" "}
                  {preview(replyTo.content)}
                </span>
                <button
                  aria-label="Cancel reply"
                  onClick={onCancelReply}
                  className="flex size-5 items-center justify-center rounded-full hover:bg-hover hover:text-ink"
                >
                  <XIcon size={11} weight="bold" />
                </button>
              </div>
            )}
            {hasAtt && (
              <div className="flex h-16 items-center gap-2 overflow-x-auto px-3 pt-3 [scrollbar-width:none]">
                {attachments.map((a) => (
                  <AttachmentChip
                    key={a.id}
                    a={a}
                    exiting={exiting.includes(a.id)}
                    onRemove={() => removeAttachment(a.id)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        <input
          ref={fileRef}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = "";
          }}
        />

        {/* Hidden mirror at expanded width (frame - 24px) for wrap measurement. */}
        <div
          ref={measureRef}
          aria-hidden
          className="tiptap pointer-events-none invisible absolute top-0 left-3 text-x14 leading-[20px]"
          style={{ width: "calc(100% - 24px)" }}
        />

        <AnimatePresence>
          {dictating && (
            <DictationBar
              accent={bot.accent}
              accentText={bot.accentText}
              onCancel={() => {
                setDictating(false);
                editor?.commands.focus("end");
              }}
              onMemo={(memo) => {
                setDictating(false);
                setAttachments((list) => [...list, memo]);
                editor?.commands.focus("end");
              }}
              onDone={(text) => {
                setDictating(false);
                if (text) editor?.chain().focus("end").insertContent((editor.isEmpty ? "" : " ") + text).run();
                else editor?.commands.focus("end");
              }}
            />
          )}
        </AnimatePresence>

        {/* 28px controls sit 8px from the edges in both modes, so they never move. */}
        <div className="absolute inset-x-2 bottom-2 flex h-7 items-center justify-between">
          <AttachMenu onAttach={() => fileRef.current?.click()} />
          <div className="flex items-center gap-2">
            <button
              aria-label="Start voice input"
              onClick={() => setDictating(true)}
              className="composer-secondary"
            >
              <MicrophoneIcon size={16} weight="fill" />
            </button>
            {busy && canSend && (
              <button aria-label="Stop" title="Stop (Esc)" onClick={onStop} className="composer-secondary">
                <StopIcon size={14} weight="fill" />
              </button>
            )}
            <button
              aria-label={stops ? "Stop" : busy ? "Send after this reply" : "Send message"}
              title={busy && canSend ? "Send after this reply" : undefined}
              disabled={!stops && !canSend}
              onClick={stops ? onStop : submit}
              className="composer-cta disabled:opacity-40"
              style={
                {
                  "--cta-fill": bot.accent,
                  "--cta-text": bot.accentText,
                } as React.CSSProperties
              }
            >
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={stops ? "stop" : "send"}
                  initial={{ opacity: 0, scale: 0.6, filter: "blur(2px)" }}
                  animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                  exit={{ opacity: 0, scale: 0.6, filter: "blur(2px)" }}
                  transition={{ duration: 0.15 }}
                  className="flex"
                >
                  {stops ? <StopIcon size={14} weight="fill" /> : <ArrowUpIcon size={16} weight="bold" />}
                </motion.span>
              </AnimatePresence>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Messages that wait for the reply in progress, above the field.
function Queue({ items, held, onRemove, onContinue }: { items: QueuedMessage[]; held: boolean; onRemove: (id: string) => void; onContinue: () => void }) {
  return (
    <div className="pointer-events-auto mx-auto mb-2 flex max-w-[768px] flex-col rounded-[16px] bg-elevated p-1.5 text-x13 shadow-[var(--shadow-composer)]" aria-label="Waiting messages">
      <div className="flex h-7 items-center justify-between pr-1 pl-2 text-ink-tertiary">
        <span>{held ? "Not sent yet" : "Next"}</span>
        {held && (
          <button onClick={onContinue} className="h-6 rounded-full bg-ink px-2.5 font-medium text-on-ink transition-colors hover:bg-ink-hover">
            Send
          </button>
        )}
      </div>
      <div className="max-h-[120px] overflow-y-auto">
        {items.map((m) => (
          <div key={m.id} className="flex h-7 items-center gap-2 rounded-[10px] pr-1 pl-2 hover:bg-hover">
            <span className="min-w-0 flex-1 truncate text-ink">{preview(m.content) || m.attachments?.map((a) => a.name).join(", ")}</span>
            <button
              aria-label="Remove this message"
              onClick={() => onRemove(m.id)}
              className="flex size-5 items-center justify-center rounded-full text-ink-tertiary hover:bg-hover hover:text-ink"
            >
              <XIcon size={11} weight="bold" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function AttachMenu({ onAttach }: { onAttach: () => void }) {
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label="Composer actions"
        className="composer-secondary"
      >
        <PlusIcon size={16} weight="bold" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner
          side="top"
          align="start"
          sideOffset={4}
          alignOffset={-9}
        >
          <Menu.Popup className="popover flex min-w-[200px] flex-col rounded-[16px] bg-elevated p-1.5 text-x14 leading-[20px] shadow-[var(--shadow-popover)] outline-none">
            <MenuItem
              icon={<PaperclipIcon size={16} weight="regular" />}
              label="Attach files"
              onClick={onAttach}
            />
            <MenuItem icon={<RecordGlyph />} label="Teach a task" onClick={() => ui.set({ teachOpen: true })} />
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function MenuItem({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick?: () => void;
}) {
  return (
    <Menu.Item
      onClick={onClick}
      className="flex h-8 items-center gap-1.5 rounded-[10px] px-2.5 text-ink outline-none data-[highlighted]:bg-hover"
    >
      <span className="flex size-4 items-center justify-center text-icon-secondary">
        {icon}
      </span>
      {label}
    </Menu.Item>
  );
}

// Record mark used for "Teach a task": red ring with a filled dot.
function RecordGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <circle cx="8" cy="8" r="6.25" stroke="#e72e3b" strokeWidth="1.5" />
      <circle cx="8" cy="8" r="3.5" fill="#e72e3b" />
    </svg>
  );
}
