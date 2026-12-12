import { useEffect, useRef } from "react";
import { motion } from "motion/react";
import type { Bot, Message } from "../lib/bots";
import { messageEnter } from "../lib/motion";
import { ScrollArea } from "./ScrollArea";
import { MessageRow, type MessageHandlers } from "./chat/MessageRow";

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

function EmptyState({ bot }: { bot: Bot }) {
  return (
    <div className="flex h-full flex-col items-center justify-center pb-24">
      <motion.p
        {...messageEnter}
        key={bot.id}
        className="text-x22 font-medium tracking-tight text-ink"
      >
        What can {bot.name} do for you?
      </motion.p>
    </div>
  );
}
