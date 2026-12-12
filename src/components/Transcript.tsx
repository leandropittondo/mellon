import { useEffect, useRef } from "react";
import type { Bot, Message } from "../lib/bots";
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
      <div ref={endRef} />
    </ScrollArea>
  );
}
