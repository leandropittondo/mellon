import { Dialog as Base } from "@base-ui/react/dialog";
import { ArrowUpIcon, CursorClickIcon, DesktopIcon, XIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { ui } from "../../lib/app";
import type { Attachment, Bot } from "../../lib/bots";
import { isTauri, startPick } from "../../lib/picker";
import { useStore } from "../../lib/store";
import { doOnScreen } from "../../lib/talk";
import { BotAvatar } from "../BotAvatar";
import { Kbd } from "../ui/Controls";
import { call } from "../../lib/tauri";
import { toast } from "../ui/Toast";

// Summon: ⌥Space opens a floating field for the active Bot.
// "Point" covers the screen with the picker; the capture comes back attached.
export function QuickAsk({
  open,
  onOpenChange,
  bot,
  onSend,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  bot: Bot;
  onSend: (text: string, attachments: Attachment[]) => void;
}) {
  const [text, setText] = useState("");
  const picked = useStore(ui, (s) => s.pickAttachment);
  const canSend = !!text.trim() || !!picked;

  const send = () => {
    if (!canSend) return;
    onSend(text.trim() || "What is this?", picked ? [picked] : []);
    setText("");
    ui.set({ pickAttachment: null });
    onOpenChange(false);
  };

  // In the app behind Pronto, as if it had been said with the keys held.
  const doIt = async () => {
    const what = text.trim();
    if (!isTauri || !what || picked) return;
    onOpenChange(false);
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().hide();
    await call("give_focus_back").catch(() => {});
    if (await doOnScreen(what).catch(() => false)) return setText("");
    await getCurrentWindow().show();
    toast("A Bot is already using the computer", { type: "error" });
  };

  return (
    <Base.Root open={open} onOpenChange={onOpenChange}>
      <Base.Portal>
        <Base.Backdrop className="dialog-backdrop fixed inset-0 z-50 bg-black/20" />
        <Base.Popup className="dialog-popup fixed top-[22%] left-1/2 z-50 w-[min(600px,100vw-32px)] -translate-x-1/2 overflow-hidden rounded-[22px] bg-elevated shadow-[var(--shadow-modal)] outline-none">
          <Base.Title className="sr-only">Summon</Base.Title>
          {picked && (
            <div className="flex items-center gap-2.5 px-4 pt-3">
              <div className="chip-pop group relative">
                <img
                  src={picked.url}
                  alt={picked.name}
                  className="h-14 max-w-[160px] rounded-[10px] object-cover shadow-[inset_0_0_0_0.5px_var(--c-border-2)]"
                />
                <button
                  aria-label="Remove selection"
                  onClick={() => ui.set({ pickAttachment: null })}
                  className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-ink text-on-ink shadow-[var(--shadow-control)]"
                >
                  <XIcon size={10} weight="bold" />
                </button>
              </div>
              <span className="min-w-0 truncate text-x13 text-ink-secondary">
                {picked.name.replace(/\.png$/, "")}
              </span>
            </div>
          )}
          <div className="flex h-[60px] items-center gap-3 pr-3 pl-4">
            <BotAvatar bot={bot} size={28} follow="always" />
            <input
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.metaKey ? doIt() : send())}
              placeholder={
                picked ? "Ask about your selection" : `Ask ${bot.name} anything`
              }
              className="h-full min-w-0 flex-1 bg-transparent text-x17 text-ink outline-none placeholder:text-ink-quaternary"
            />
            <button
              aria-label="Send"
              onClick={send}
              disabled={!canSend}
              className="composer-cta disabled:opacity-40"
              style={
                {
                  "--cta-fill": bot.accent,
                  "--cta-text": bot.accentText,
                } as React.CSSProperties
              }
            >
              <ArrowUpIcon size={16} weight="bold" />
            </button>
          </div>
          <div className="flex h-9 items-center justify-between border-t-[0.5px] border-border-3 px-2 text-x13 text-ink-tertiary">
            <button
              onClick={() => startPick()}
              disabled={!isTauri}
              title={isTauri ? undefined : "Available in the desktop app"}
              className="flex h-7 items-center gap-1.5 rounded-full px-2 transition-colors duration-[120ms] hover:bg-hover hover:text-ink disabled:pointer-events-none disabled:opacity-50"
            >
              <CursorClickIcon size={13} />
              {picked ? "Pick again" : "Point at something on screen"}
            </button>
            <span className="flex items-center gap-1">
              <button
                onClick={doIt}
                disabled={!isTauri || !text.trim() || !!picked}
                title="In the app you had in front"
                className="flex h-7 items-center gap-1.5 rounded-full px-2 transition-colors duration-[120ms] hover:bg-hover hover:text-ink disabled:pointer-events-none disabled:opacity-50"
              >
                <DesktopIcon size={13} />
                Do it on screen <Kbd>⌘</Kbd>
                <Kbd>↵</Kbd>
              </button>
              <span className="flex items-center gap-1 px-2">
                <Kbd>↵</Kbd> to send
              </span>
            </span>
          </div>
        </Base.Popup>
      </Base.Portal>
    </Base.Root>
  );
}
