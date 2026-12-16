import type { Question } from "./bots";
import { updateMessage } from "./chats";
import { createStore } from "./store";

// Questions a Bot asks in the chat with buttons or a form. The reply waits for
// the answer; writing a message instead answers it too.

type Answers = Record<string, string | string[]>;
type Waiting = { messageId: string; index: number; done: (a: Answers | string | null) => void };

/** The open question of each chat. */
export const open = createStore({ chats: {} as Record<string, Waiting> });

export function askInChat(chatId: string, messageId: string, question: Question, signal: AbortSignal): Promise<Answers | string | null> {
  let index = 0;
  updateMessage(chatId, messageId, (m) => {
    index = m.questions?.length ?? 0;
    return { questions: [...(m.questions ?? []), question] };
  });
  return new Promise((resolve) => {
    const done = (a: Answers | string | null) => {
      signal.removeEventListener("abort", cancel);
      open.set((s) => {
        const { [chatId]: _, ...rest } = s.chats;
        return { chats: rest };
      });
      updateMessage(chatId, messageId, (m) => ({
        questions: m.questions?.map((q, i) =>
          i !== index ? q : a && typeof a === "object" ? { ...q, answers: a } : { ...q, closed: true, ...(a ? { wrote: a as string } : {}) },
        ),
      }));
      resolve(a);
    };
    const cancel = () => done(null);
    signal.addEventListener("abort", cancel, { once: true });
    open.set((s) => ({ chats: { ...s.chats, [chatId]: { messageId, index, done } } }));
  });
}

/** Reads the question a model asked for, or says what is wrong with it. */
export function readQuestion(input: unknown): Question | string {
  const i = (input ?? {}) as { title?: unknown; fields?: unknown };
  if (typeof i.title !== "string" || !i.title.trim()) return "Give a title.";
  if (!Array.isArray(i.fields) || !i.fields.length || i.fields.length > 8) return "Give 1 to 8 fields.";
  const ids = new Set<string>();
  const fields: Question["fields"] = [];
  for (const [n, raw] of i.fields.entries()) {
    const f = (raw ?? {}) as Record<string, unknown>;
    const type = f.type as Question["fields"][number]["type"];
    if (!["choice", "multiple", "text", "long_text", "number", "date"].includes(type)) return `Field ${n + 1} has an unknown type.`;
    const options = (Array.isArray(f.options) ? f.options : [])
      .map((o) => (typeof o === "string" ? { label: o } : { label: String(o?.label ?? ""), detail: o?.detail ? String(o.detail) : undefined }))
      .filter((o) => o.label)
      .slice(0, 12);
    if ((type === "choice" || type === "multiple") && options.length < 2) return `Field ${n + 1} needs at least 2 options.`;
    let id = typeof f.id === "string" && f.id ? f.id : `field_${n + 1}`;
    while (ids.has(id)) id += "_";
    ids.add(id);
    fields.push({ id, type, label: typeof f.label === "string" ? f.label : "", ...(options.length ? { options } : {}), required: f.required !== false });
  }
  return { title: i.title.trim(), fields };
}
