import { useState } from "react";
import { botStore, ui } from "../../lib/app";
import { describe, MIN_EVERY, nextRun, routines, saveRoutine, type Schedule } from "../../lib/routines";
import { useStore } from "../../lib/store";
import { Field } from "../settings/panes";
import { Button } from "../ui/Button";
import { Select, TextInput } from "../ui/Controls";
import { Dialog, DialogBody, DialogFooter, DialogHeader } from "../ui/Dialog";
import { toast } from "../ui/Toast";

/** Writes a routine: what a Bot does on its own, and when. */
export function RoutineDialog() {
  const r = useStore(ui, (s) => s.routine);
  const close = () => ui.set({ routine: null });
  return (
    <Dialog open={!!r} onOpenChange={(o) => !o && close()}>
      {r && <Form key={r.id ?? r.botId} {...r} onClose={close} />}
    </Dialog>
  );
}

// For the two pickers of the browser, which read and write local time.
const local = (t: number) => new Date(t - new Date(t).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const DAYS = ["S", "M", "T", "W", "T", "F", "S"];
const NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const EVERY = [MIN_EVERY, 15, 30, 60, 120, 240, 480, 720];

function Form({ botId, id, onClose }: { botId: string; id?: string; onClose: () => void }) {
  const old = routines.get(id);
  const bot = botStore.get().bots.find((b) => b.id === botId);
  const [title, setTitle] = useState(old?.title ?? "");
  const [prompt, setPrompt] = useState(old?.prompt ?? "");
  const s = old?.schedule;
  const [kind, setKind] = useState<Schedule["kind"]>(s?.kind ?? "daily");
  const [time, setTime] = useState(s?.kind === "daily" ? s.time : "09:00");
  const [days, setDays] = useState(s?.kind === "daily" ? s.days : []);
  const [minutes, setMinutes] = useState(s?.kind === "every" ? s.minutes : 60);
  const [at, setAt] = useState(local(s?.kind === "once" ? s.at : Date.now() + 3_600_000));

  const schedule: Schedule =
    kind === "daily" ? { kind, time, days: days.length === 7 ? [] : [...days].sort() } : kind === "every" ? { kind, minutes } : { kind, at: new Date(at).getTime() };
  const next = (kind !== "daily" || time) && (kind !== "once" || at) ? nextRun(schedule) : undefined;

  const save = () => {
    saveRoutine({ botId, title: title.trim(), prompt: prompt.trim(), schedule }, id);
    toast(id ? "Routine saved" : "Routine created", { type: "success", description: describe(schedule) });
    onClose();
  };

  return (
    <form
      className="flex min-h-0 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim() && prompt.trim() && next) save();
      }}
    >
      <DialogHeader title={id ? "Edit routine" : `New routine for ${bot?.name}`} />
      <DialogBody className="flex flex-col gap-4">
        <Field label="Name">
          <TextInput autoFocus value={title} maxLength={60} placeholder="Morning summary" onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="What to do">
          <textarea
            value={prompt}
            rows={4}
            placeholder="Look at my calendar and tell me what matters today. Say nothing if it is empty."
            onChange={(e) => setPrompt(e.target.value)}
            className="selectable w-full resize-none rounded-[10px] bg-elevated px-3 py-2 text-x15 leading-[21px] text-ink shadow-[0_0_0_0.5px_var(--c-border-2)] outline-none placeholder:text-ink-quaternary focus:shadow-[0_0_0_0.5px_var(--c-border-1),0_0_0_3px_var(--c-hover)]"
          />
        </Field>
        <div className="flex flex-col gap-1.5">
          <span className="pl-1 text-x13 text-ink-secondary">When</span>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              label="When"
              align="start"
              value={kind}
              onChange={(v) => setKind(v as Schedule["kind"])}
              options={[
                { value: "daily", label: "On days" },
                { value: "every", label: "Every so often" },
                { value: "once", label: "Once" },
              ]}
            />
            {kind === "daily" && <TextInput type="time" aria-label="Time" value={time} onChange={(e) => setTime(e.target.value)} className="!w-[120px]" />}
            {kind === "once" && <TextInput type="datetime-local" aria-label="Date and time" value={at} onChange={(e) => setAt(e.target.value)} className="!w-[230px]" />}
            {kind === "every" && (
              <Select
                label="How often"
                value={String(minutes)}
                onChange={(v) => setMinutes(Number(v))}
                options={[...new Set([...EVERY, minutes])].sort((a, b) => a - b).map((m) => ({ value: String(m), label: describe({ kind: "every", minutes: m }) }))}
              />
            )}
          </div>
          {kind === "daily" && (
            <div className="mt-1 flex gap-1.5" role="group" aria-label="Days">
              {DAYS.map((d, i) => {
                const on = !days.length || days.includes(i);
                return (
                  <button
                    key={i}
                    type="button"
                    aria-label={NAMES[i]}
                    aria-pressed={on}
                    onClick={() => {
                      const now = days.length ? days : [0, 1, 2, 3, 4, 5, 6];
                      const rest = now.includes(i) ? now.filter((x) => x !== i) : [...now, i];
                      if (rest.length) setDays(rest.length === 7 ? [] : rest);
                    }}
                    className={`size-8 rounded-full text-x13 transition-colors ${on ? "bg-ink text-on-ink" : "bg-secondary text-ink-tertiary hover:bg-secondary-hover"}`}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <p className="m-0 pl-1 text-x13 text-ink-tertiary">
          {next ? `Next: ${new Date(next).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}. ${bot?.name} tells you only when there is something to tell.` : "Pick a time that is still to come."}
        </p>
      </DialogBody>
      <DialogFooter>
        <Button size="lg" className="flex-1" onClick={onClose}>
          Cancel
        </Button>
        <Button size="lg" type="submit" variant="primary" className="flex-1" disabled={!title.trim() || !prompt.trim() || !next}>
          {id ? "Save" : "Create"}
        </Button>
      </DialogFooter>
    </form>
  );
}
