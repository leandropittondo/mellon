import { useEffect, useRef } from "react";
import { motion } from "motion/react";
import type { Bot, Message } from "../lib/bots";
import { messageEnter } from "../lib/motion";
import { ScrollArea } from "./ScrollArea";
import { MessageRow, type MessageHandlers } from "./chat/MessageRow";
import { BotAvatar } from "./BotAvatar";

export function Transcript({
  bot,
  messages,
  ...handlers
}: { bot: Bot; messages: Message[] } & MessageHandlers) {
  const endRef = useRef<HTMLDivElement>(null);
  const last = messages[messages.length - 1];

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, last?.content]);

  if (messages.length === 0) return <EmptyState bot={bot} />;

  return (
    <ScrollArea
      className="selectable h-full"
      contentClassName="mx-auto flex max-w-[816px] flex-col gap-[18px] px-6 pt-16 pb-32"
    >
      {messages.map((m) => (
        <MessageRow
          key={m.id}
          m={m}
          bot={bot}
          quoted={
            m.replyTo ? messages.find((x) => x.id === m.replyTo) : undefined
          }
          {...handlers}
        />
      ))}
      <div ref={endRef} />
    </ScrollArea>
  );
}

const SUGGESTIONS = [
  "Plan my week from my calendar",
  "Summarize a document",
  "Draft a reply to an email",
];

// The empty chat is the Bot itself: a large mascot that watches the pointer,
// a greeting and a few things to start with.
function EmptyState({ bot }: { bot: Bot }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-5 pb-24">
      <motion.div
        key={`face-${bot.id}`}
        initial={{ opacity: 0, scale: 0.6, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 18 }}
      >
        <BotAvatar bot={bot} size={88} follow="always" />
      </motion.div>
      <motion.div {...messageEnter} key={bot.id} className="flex flex-col items-center gap-1 text-center">
        <p className="text-x22 font-semibold tracking-tight text-ink">Hi, I'm {bot.name}.</p>
        <p className="text-x15 text-ink-tertiary">What should we work on?</p>
      </motion.div>
      <div className="flex flex-wrap justify-center gap-2 px-6">
        {SUGGESTIONS.map((s, i) => (
          <motion.button
            key={`${bot.id}-${s}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 + i * 0.05, duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
            onClick={() => window.dispatchEvent(new CustomEvent("semibot:prefill", { detail: s }))}
            className="h-8 rounded-full border border-border-2 px-3.5 text-x14 text-ink-secondary transition-colors duration-[120ms] hover:border-accent/40 hover:bg-accent-soft hover:text-ink active:scale-[0.97]"
          >
            {s}
          </motion.button>
        ))}
      </div>
    </div>
  );
}
