import { useEffect, useRef } from "react";
import type { Bot, Message } from "../lib/bots";
import { ScrollArea } from "./ScrollArea";
import { MessageRow, type MessageHandlers } from "./chat/MessageRow";

export function Transcript({
  bot,
  chatId,
  messages,
  ...handlers
}: { bot: Bot; chatId?: string; messages: Message[] } & MessageHandlers) {
  const endRef = useRef<HTMLDivElement>(null);
  const last = messages[messages.length - 1];

  const shown = useRef<string>(undefined);

  // A reply lands whole: one taller than the window is read from its start.
  useEffect(() => {
    const end = endRef.current;
    const row = end?.previousElementSibling;
    const landed = last?.role === "assistant" && !last.pending && shown.current === last.id;
    shown.current = last?.id;
    if (landed && row && row.clientHeight > window.innerHeight - 250) row.scrollIntoView({ block: "start" });
    else end?.scrollIntoView({ block: "end" });
  }, [chatId, messages.length, last?.content]);

  // The home screen (Home.tsx) covers an empty conversation.
  if (messages.length === 0) return null;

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
      {/* Clear of the message field. */}
      <div ref={endRef} className="scroll-mb-32" />
    </ScrollArea>
  );
}
