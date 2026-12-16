import { botStore } from "./app";
import { chats, isRunning } from "./chats";
import { createCollection } from "./db";
import { busyElsewhere, newChat, run } from "./runs";
import { isMainWindow } from "./tauri";

// Things a Bot does on its own, at set times. Each routine writes in a chat of
// its own, and only when it has something to tell.

export type Schedule =
  /** Days of the week, 0 for Sunday; every day when empty. */
  | { kind: "daily"; time: string; days: number[] }
  | { kind: "every"; minutes: number }
  | { kind: "once"; at: number };

export type Run = { at: number; result: "told" | "quiet" | "failed" | "stopped" };

export type Routine = {
  id: string;
  botId: string;
  title: string;
  prompt: string;
  schedule: Schedule;
  enabled: boolean;
  nextAt?: number;
  chatId?: string;
  runs: Run[];
  createdAt: number;
};

export const routines = createCollection<Routine>("routines");
export const MIN_EVERY = 5;

/** When a schedule comes next, after a moment. Nothing when it never does. */
export function nextRun(s: Schedule, after = Date.now()): number | undefined {
  if (s.kind === "once") return s.at > after ? s.at : undefined;
  if (s.kind === "every") return after + s.minutes * 60_000;
  const [h, m] = s.time.split(":").map(Number);
  for (let i = 0; i < 8; i++) {
    const d = new Date(after);
    d.setDate(d.getDate() + i);
    d.setHours(h, m, 0, 0);
    if (d.getTime() > after && (!s.days.length || s.days.includes(d.getDay()))) return d.getTime();
  }
}

export function saveRoutine(r: Pick<Routine, "botId" | "title" | "prompt" | "schedule">, id?: string): Routine {
  const nextAt = nextRun(r.schedule);
  if (id && routines.get(id)) {
    routines.update(id, { ...r, enabled: true, nextAt });
    return routines.get(id)!;
  }
  const fresh: Routine = { ...r, id: crypto.randomUUID(), enabled: true, nextAt, runs: [], createdAt: Date.now() };
  routines.add(fresh);
  return fresh;
}

export const setEnabled = (r: Routine, enabled: boolean) =>
  routines.update(r.id, { enabled, nextAt: enabled ? nextRun(r.schedule) : undefined });

/** Starts the routines that are due. One missed while the Mac was off or asleep
 * runs once, not once per time missed. */
export function runDue() {
  if (!isMainWindow) return;
  const now = Date.now();
  for (const r of routines.all()) if (r.enabled && r.nextAt && r.nextAt <= now) void runRoutine(r.id);
}

export async function runRoutine(id: string) {
  const r = routines.get(id);
  if (!r || !botStore.get().bots.some((b) => b.id === r.botId)) return;
  // Still at the last one: this time is tried again in a moment.
  if (isRunning(r.chatId) || busyElsewhere(r.chatId)) return;
  // Moved on first, so a quit in the middle doesn't run it again and again.
  const nextAt = nextRun(r.schedule);
  const chatId = chats.get(r.chatId) ? r.chatId! : newChat(r.botId, r.title, r.id);
  routines.update(id, { chatId, nextAt, enabled: r.enabled && nextAt !== undefined });
  const at = Date.now();
  const { kind } = await run(chatId, { id: crypto.randomUUID(), content: r.prompt }, { title: r.title, prompt: r.prompt });
  const result = kind === "finished" ? "told" : kind;
  routines.update(id, (x) => ({ ...x, runs: [{ at, result }, ...x.runs].slice(0, 20) as Run[] }));
}

const time = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
};
const dayName = (d: number) => new Date(2023, 0, 1 + d).toLocaleDateString("en-US", { weekday: "short" });

/** A schedule in words. */
export function describe(s: Schedule): string {
  if (s.kind === "once") return new Date(s.at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  if (s.kind === "every") return s.minutes % 60 ? `Every ${s.minutes} minutes` : s.minutes === 60 ? "Every hour" : `Every ${s.minutes / 60} hours`;
  const days = [...s.days].sort().join("");
  const when = !days || days === "0123456" ? "Every day" : days === "12345" ? "Weekdays" : days === "06" ? "Weekends" : [...s.days].sort().map(dayName).join(", ");
  return `${when} at ${time(s.time)}`;
}

/** Reads the schedule a model asked for, or says what is wrong with it. */
export function readSchedule(i: Record<string, unknown>): Schedule | string {
  if (typeof i.in_minutes === "number" && i.in_minutes > 0) return { kind: "once", at: Date.now() + i.in_minutes * 60_000 };
  if (typeof i.at === "string" && i.at) {
    const at = new Date(i.at).getTime();
    if (Number.isNaN(at)) return "Give `at` as YYYY-MM-DDTHH:MM, in the user's local time.";
    return at > Date.now() ? { kind: "once", at } : `That time has passed. It is ${new Date().toString()} now.`;
  }
  if (typeof i.every_minutes === "number") {
    return i.every_minutes >= MIN_EVERY ? { kind: "every", minutes: Math.round(i.every_minutes) } : `The shortest interval is ${MIN_EVERY} minutes.`;
  }
  if (typeof i.time === "string" && /^([01]?\d|2[0-3]):[0-5]\d$/.test(i.time)) {
    const days = Array.isArray(i.days) ? [...new Set(i.days.map(Number))].filter((d) => d >= 0 && d <= 6) : [];
    return { kind: "daily", time: i.time.padStart(5, "0"), days };
  }
  return "Give when: `time` as HH:MM (with `days` if not every day), `every_minutes`, `at`, or `in_minutes`.";
}
