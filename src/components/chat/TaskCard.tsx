import { CaretRightIcon } from "@phosphor-icons/react";
import { botStore } from "../../lib/app";
import type { DelegatedTask } from "../../lib/bots";
import { chats } from "../../lib/chats";
import { useCollection } from "../../lib/db";
import { useStore } from "../../lib/store";
import { goTo } from "../../lib/view";
import { BotAvatar } from "../BotAvatar";

/** The work Mellon passed to other Bots in a reply, as it stands now. Each line
 * opens the chat where that Bot works. */
export function TaskCard({ tasks }: { tasks: DelegatedTask[] }) {
  const bots = useStore(botStore, (s) => s.bots);
  const all = useCollection(chats);
  return (
    <div className="mb-3 flex w-[min(560px,100%)] flex-col gap-0.5 rounded-2xl bg-elevated p-1.5 shadow-[0_0_0_0.5px_var(--c-border-2)]">
      {tasks.map((t) => {
        const bot = bots.find((b) => b.id === t.botId);
        const chat = all.find((c) => c.id === t.chatId);
        const last = chat && [...chat.messages].reverse().find((m) => m.role === "assistant");
        const asking = !!last?.pending && !!last.questions?.some((q) => !q.answers && !q.closed);
        const state = !chat || !bot
          ? "Deleted"
          : asking
            ? "Waiting for your answer"
            : last?.pending
              ? (last.status ?? "Working…")
              : last?.failed
                ? "Didn't finish"
                : "Done";
        return (
          <button
            key={t.chatId}
            disabled={!chat || !bot}
            onClick={() => goTo(t.chatId)}
            className="flex w-full items-center gap-3 rounded-[12px] px-2 py-2 text-left transition-colors duration-[120ms] outline-none enabled:hover:bg-hover focus-visible:shadow-[inset_0_0_0_1.5px_var(--c-accent-ring)]"
          >
            {bot ? <BotAvatar bot={bot} size={32} follow={false} /> : <span className="size-8 shrink-0 rounded-full bg-secondary" />}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-x14 text-ink">
                {bot?.name ?? "Bot"} <span className="text-ink-tertiary">· {t.title}</span>
              </span>
              <span className={`block truncate text-x13 ${asking ? "text-accent" : "text-ink-tertiary"}`}>{state}</span>
            </span>
            {chat && bot && <CaretRightIcon size={12} weight="bold" className="shrink-0 text-ink-quaternary" />}
          </button>
        );
      })}
    </div>
  );
}
