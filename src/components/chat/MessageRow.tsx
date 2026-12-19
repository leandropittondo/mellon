import { Menu } from "@base-ui/react/menu";
import {
  ArrowBendUpLeftIcon,
  ClockIcon,
  CopyIcon,
  DotsThreeIcon,
  PencilSimpleIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import {
  preview,
  type Attachment,
  type Bot,
  type Message,
} from "../../lib/bots";
import { messageEnter } from "../../lib/motion";
import { TypingDots } from "../TypingDots";
import { toast } from "../ui/Toast";
import { AttachmentCard, ChartCard } from "./Attachments";
import { AppCard } from "./AppCard";
import { TaskCard } from "./TaskCard";
import { QuestionCard } from "./QuestionCard";
import { ACTION_BTN, ReactionChips, ReactionPicker } from "./Reactions";

export type MessageHandlers = {
  onReact: (id: string, emoji: string) => void;
  onReply: (m: Message) => void;
  onEdit: (id: string, text: string) => void;
  onDelete: (id: string) => void;
  onOpenAttachment: (a: Attachment) => void;
};

// Hovering a message shows a toolbar beside the bubble, vertically
// centered: react / reply / more for the bot, more / reply for the user.
export function MessageRow({
  m,
  bot,
  quoted,
  chatId,
  found,
  ...h
}: { m: Message; bot: Bot; quoted?: Message; chatId?: string; found?: boolean } & MessageHandlers) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const isUser = m.role === "user";
  const open = menuOpen || pickerOpen;

  const copy = (text: string, label = "Copied") => {
    navigator.clipboard?.writeText(text);
    toast(label);
  };

  const moreMenu = (
    <Menu.Root open={menuOpen} onOpenChange={setMenuOpen}>
      <Menu.Trigger aria-label="Message actions" className={ACTION_BTN}>
        <DotsThreeIcon size={18} weight="bold" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner
          side="bottom"
          align={isUser ? "end" : "start"}
          sideOffset={6}
          className="z-40"
        >
          <Menu.Popup className="popover flex min-w-[200px] flex-col gap-0.5 rounded-[16px] bg-elevated p-1.5 text-x14 leading-5 shadow-[var(--shadow-popover)] outline-none">
            <Item
              icon={<CopyIcon />}
              label="Copy"
              onClick={() => copy(m.content)}
            />
            {!isUser && (
              <Item
                icon={<CopyIcon />}
                label="Copy as markdown"
                onClick={() => copy(m.content, "Markdown copied")}
              />
            )}
            {!isUser && (
              <Item
                icon={<CopyIcon />}
                label="Copy request ID"
                onClick={() => copy(m.id, "Request ID copied")}
              />
            )}
            {isUser && (
              <Item
                icon={<PencilSimpleIcon />}
                label="Edit"
                onClick={() => setEditing(true)}
              />
            )}
            {isUser && <div className="mx-2 my-1 h-px bg-border-3" />}
            {isUser && (
              <Item
                icon={<TrashIcon />}
                label="Delete"
                danger
                onClick={() => h.onDelete(m.id)}
              />
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );

  const actions = (
    <div
      className="msg-actions flex shrink-0 items-center gap-0.5 self-center"
      data-open={open || undefined}
    >
      {!isUser && (
        <ReactionPicker
          side="right"
          onPick={(e) => h.onReact(m.id, e)}
          onOpenChange={setPickerOpen}
        />
      )}
      {isUser && moreMenu}
      <button
        aria-label="Reply"
        onClick={() => h.onReply(m)}
        className={ACTION_BTN}
      >
        <ArrowBendUpLeftIcon
          size={16}
          className={isUser ? "-scale-x-100" : ""}
        />
      </button>
      {!isUser && moreMenu}
    </div>
  );

  const files = !!m.attachments?.length && (
        <div className={`mb-1.5 flex w-full max-w-[640px] flex-wrap gap-1.5 ${isUser ? "justify-end" : ""}`}>
          {m.attachments.map((a) =>
            a.chart ? (
              <ChartCard key={a.id} a={a} onOpen={() => h.onOpenAttachment(a)} />
            ) : (
              <AttachmentCard key={a.id} a={a} onOpen={() => h.onOpenAttachment(a)} />
            ),
          )}
        </div>
  );

  if (m.routine)
    return (
      <div id={`m-${m.id}`} className="flex items-center justify-center gap-1.5 text-x13 text-ink-tertiary" title={m.content}>
        <ClockIcon size={13} />
        {m.routine}
        {m.at && <span>· {new Date(m.at).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}</span>}
      </div>
    );

  // Passed on by Mellon, so it isn't a bubble of the person.
  if (m.from)
    return (
      <div id={`m-${m.id}`} className="scroll-mt-16 rounded-2xl bg-secondary px-4 py-3">
        <p className="m-0 text-x13 text-ink-tertiary">Task from {m.from}</p>
        <p className="selectable m-0 mt-1 text-x14 whitespace-pre-wrap text-ink-secondary">{m.content}</p>
      </div>
    );

  return (
    <motion.div
      {...messageEnter}
      id={`m-${m.id}`}
      className={`msg-row flex rounded-[14px] transition-colors duration-500 ${found ? "bg-accent-soft shadow-[0_0_0_8px_var(--color-accent-soft)]" : ""} scroll-mt-16 flex-col ${isUser ? "items-end" : "items-start"}`}
    >
      {quoted && (
        <div
          className={`mb-1 flex max-w-[480px] items-center gap-1.5 px-3 text-x13 text-ink-tertiary ${isUser ? "flex-row-reverse" : ""}`}
        >
          <ArrowBendUpLeftIcon size={12} className="shrink-0" />
          <span className="truncate">
            In reply to: {preview(quoted.content, 120)}
          </span>
        </div>
      )}
      {isUser && files}
      <div
        className={`flex max-w-full items-start gap-2 ${isUser ? "flex-row-reverse" : ""} ${m.questions?.length || m.apps?.length || m.tasks?.length ? "w-full" : ""}`}
      >
        {editing ? (
          <EditBubble
            initial={m.content}
            onCancel={() => setEditing(false)}
            onSave={(t) => {
              h.onEdit(m.id, t);
              setEditing(false);
            }}
          />
        ) : isUser ? (
          m.content && (
            <div
              className="max-w-[560px] rounded-bubble rounded-br-[6px] px-3.5 py-[7px] whitespace-pre-wrap"
              style={
                // The neutral Bot's bubble is solid ink on light and a soft grey on dark.
                bot.accent === "var(--c-ink)"
                  ? { background: "var(--c-bubble-user)", color: "var(--c-bubble-user-text)" }
                  : { background: bot.accent, color: bot.accentText }
              }
            >
              {m.content}
            </div>
          )
        ) : (
          <div className={`min-w-0 max-w-[640px] py-[7px] ${m.questions?.length || m.apps?.length || m.tasks?.length ? "flex-1" : ""}`}>
            {m.questions?.map((q, i) => (
              <QuestionCard key={i} q={q} index={i} messageId={m.id} chatId={chatId} />
            ))}
            {!!m.tasks?.length && <TaskCard tasks={m.tasks} />}
            {m.apps?.map((a) => (
              <AppCard key={a.url} card={a} botId={bot.id} />
            ))}
            {m.content && (
              <div className="prose-chat">
                <ReactMarkdown
                  // A single $ is a price, not math; formulas use $$.
                  remarkPlugins={[remarkGfm, [remarkMath, { singleDollarTextMath: false }]]}
                  rehypePlugins={[rehypeKatex]}
                >
                  {m.content}
                </ReactMarkdown>
              </div>
            )}
            {m.pending && (m.status ? <StatusLine text={m.status} /> : !m.content && <TypingDots />)}
          </div>
        )}
        {!m.pending && !editing && actions}
      </div>
      {!isUser && files}
      <div
        className={`flex items-center gap-2 ${isUser ? "flex-row-reverse" : ""}`}
      >
        <ReactionChips
          reactions={m.reactions ?? []}
          onToggle={(e) => h.onReact(m.id, e)}
        />
        {m.editedAt && (
          <span className="mt-1 px-1 text-x13 text-ink-quaternary">Edited</span>
        )}
      </div>
    </motion.div>
  );
}

function Item({
  icon,
  label,
  onClick,
  danger,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <Menu.Item
      onClick={onClick}
      className={`flex h-8 items-center gap-1.5 rounded-[10px] px-2.5 outline-none data-[highlighted]:bg-hover [&_svg]:size-3.5 ${danger ? "text-danger" : "text-ink [&_svg]:text-icon-secondary"}`}
    >
      {icon}
      {label}
    </Menu.Item>
  );
}

function EditBubble({
  initial,
  onSave,
  onCancel,
}: {
  initial: string;
  onSave: (t: string) => void;
  onCancel: () => void;
}) {
  const [v, setV] = useState(initial);
  return (
    <div
      className="bubble-in flex w-[min(560px,100%)] flex-col gap-2 rounded-[18px] bg-elevated p-2.5 shadow-[var(--shadow-composer)]"
      style={{ ["--origin" as string]: "right" }}
    >
      <textarea
        autoFocus
        value={v}
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            if (v.trim()) onSave(v.trim());
          }
          if (e.key === "Escape") onCancel();
        }}
        rows={Math.min(8, v.split("\n").length + 1)}
        className="selectable w-full resize-none bg-transparent px-1 text-x14 leading-5 text-ink outline-none"
      />
      <div className="flex justify-end gap-1.5">
        <button
          onClick={onCancel}
          className="h-7 rounded-full bg-secondary px-3 text-x13 font-medium transition-colors hover:bg-secondary-hover"
        >
          Cancel
        </button>
        <button
          disabled={!v.trim()}
          onClick={() => onSave(v.trim())}
          className="h-7 rounded-full bg-ink px-3 text-x13 font-medium text-on-ink transition-colors hover:bg-ink-hover disabled:opacity-40"
        >
          Save
        </button>
      </div>
    </div>
  );
}

// What the Bot is doing while it works. Each new step slides in over the last.
function StatusLine({ text }: { text: string }) {
  return (
    <div className="relative h-5 overflow-hidden text-x14" aria-live="polite">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={text}
          initial={{ y: 10, opacity: 0, filter: "blur(2px)" }}
          animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
          exit={{ y: -10, opacity: 0, filter: "blur(2px)" }}
          transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
          className="shimmer-text block truncate"
        >
          {text}
        </motion.span>
      </AnimatePresence>
    </div>
  );
}
