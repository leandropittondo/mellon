import { useEffect, useRef, useState } from "react";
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
  }, [chatId, messages.length, last?.content, last?.questions?.length, last?.apps?.length, last?.tasks?.length]);

  // A chart gets its height only once it is drawn: the end stays in view if it was.
  useEffect(() => {
    const end = endRef.current;
    const list = end?.parentElement;
    const port = list?.parentElement;
    if (!end || !list || !port) return;
    let height = list.clientHeight;
    const ro = new ResizeObserver(() => {
      const grown = list.clientHeight - height;
      height = list.clientHeight;
      if (grown > 0 && port.scrollHeight - grown - port.scrollTop - port.clientHeight < 40) end.scrollIntoView({ block: "end" });
    });
    ro.observe(list);
    return () => ro.disconnect();
  }, [chatId, messages.length === 0]);

  // A message found by the search comes into view and stands out for a moment.
  const [found, setFound] = useState<string>();
  useEffect(() => {
    const show = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      document.getElementById(`m-${id}`)?.scrollIntoView({ block: "center" });
      setFound(id);
      setTimeout(() => setFound((f) => (f === id ? undefined : f)), 1600);
    };
    window.addEventListener("mellon:show-message", show);
    return () => window.removeEventListener("mellon:show-message", show);
  }, []);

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
          chatId={chatId}
          found={m.id === found}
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
