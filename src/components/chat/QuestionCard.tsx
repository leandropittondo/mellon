import { CheckIcon } from "@phosphor-icons/react";
import { useState } from "react";
import type { Question, QuestionField } from "../../lib/bots";
import { open } from "../../lib/questions";
import { useStore } from "../../lib/store";
import { Button } from "../ui/Button";
import { TextInput } from "../ui/Controls";

type Values = Record<string, string | string[]>;
const filled = (v: string | string[] | undefined) => (Array.isArray(v) ? v.length > 0 : !!v?.trim());

/** What the Bot asks in the chat. One choice answers with a click; anything
 * more has a button at the end. */
export function QuestionCard({ q, index, messageId, chatId }: { q: Question; index: number; messageId: string; chatId?: string }) {
  const waiting = useStore(open, (s) => (chatId ? s.chats[chatId] : undefined));
  const live = waiting?.messageId === messageId && waiting.index === index;
  const [draft, setDraft] = useState<Values>({});
  const values = q.answers ?? draft;
  const oneClick = q.fields.length === 1 && q.fields[0].type === "choice";
  const ready = q.fields.every((f) => f.required === false || filled(draft[f.id]));

  const set = (f: QuestionField, v: string | string[]) => {
    if (!live) return;
    const next = { ...draft, [f.id]: v };
    setDraft(next);
    if (oneClick) waiting.done(next);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (live && ready) waiting.done(Object.fromEntries(Object.entries(draft).filter(([, v]) => filled(v))));
      }}
      className="mb-3 flex w-[min(480px,100%)] flex-col gap-3 rounded-2xl bg-elevated p-4 shadow-[0_0_0_0.5px_var(--c-border-2)]"
    >
      <p className="m-0 text-x15 font-medium text-ink">{q.title}</p>
      {q.fields.map((f) => (
        <Field key={f.id} f={f} value={values[f.id]} disabled={!live} onChange={(v) => set(f, v)} />
      ))}
      {live && !oneClick && (
        <div className="flex items-center justify-end gap-2">
          <Button type="submit" variant="primary" disabled={!ready}>
            Send
          </Button>
        </div>
      )}
      {!live && !q.answers && (
        <p className="m-0 text-x14 whitespace-pre-wrap text-ink-secondary">{q.wrote ? `You wrote: ${q.wrote}` : "Not answered"}</p>
      )}
    </form>
  );
}

function Field({ f, value, disabled, onChange }: { f: QuestionField; value?: string | string[]; disabled: boolean; onChange: (v: string | string[]) => void }) {
  const label = f.label && (
    <span className="text-x13 text-ink-secondary">
      {f.label}
      {f.required === false && <span className="text-ink-tertiary"> (optional)</span>}
    </span>
  );
  if (f.type === "choice" || f.type === "multiple") {
    const picked = Array.isArray(value) ? value : value ? [value] : [];
    return (
      <fieldset disabled={disabled} className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0" aria-label={f.label || undefined}>
        {label}
        {f.options?.map((o) => {
          const on = picked.includes(o.label);
          return (
            <button
              key={o.label}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(f.type === "choice" ? o.label : on ? picked.filter((x) => x !== o.label) : [...picked, o.label])}
              className={`flex min-h-9 items-center gap-2.5 rounded-[12px] px-3 py-1.5 text-left text-x14 transition-colors duration-[120ms] outline-none focus-visible:shadow-[0_0_0_2px_var(--c-accent-ring)] ${
                on ? "bg-accent-soft text-ink shadow-[inset_0_0_0_1px_var(--c-accent-ring)]" : "bg-secondary text-ink enabled:hover:bg-secondary-hover disabled:text-ink-tertiary"
              }`}
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span>{o.label}</span>
                {o.detail && <span className="text-x13 text-ink-tertiary">{o.detail}</span>}
              </span>
              {on && <CheckIcon size={14} weight="bold" className="shrink-0 text-accent" />}
            </button>
          );
        })}
      </fieldset>
    );
  }
  const text = typeof value === "string" ? value : "";
  return (
    <label className="flex flex-col gap-1.5">
      {label}
      {f.type === "long_text" ? (
        <textarea
          value={text}
          disabled={disabled}
          rows={3}
          onChange={(e) => onChange(e.target.value)}
          className="selectable w-full resize-none rounded-[10px] bg-elevated px-3 py-2 text-x15 text-ink shadow-[0_0_0_0.5px_var(--c-border-2)] outline-none focus:shadow-[0_0_0_0.5px_var(--c-border-1),0_0_0_3px_var(--c-hover)]"
        />
      ) : (
        <TextInput type={f.type === "number" ? "number" : f.type === "date" ? "date" : "text"} step="any" value={text} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  );
}
