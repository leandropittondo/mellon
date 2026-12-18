import { prefs } from "./app";
import { createCollection } from "./db";
import { createStore } from "./store";
import { language as chatLanguage } from "./talk";
import { call, isMainWindow, isTauri } from "./tauri";

// Meetings written down as they happen: the Mac's microphone is "me", what the
// Mac plays is "them" (src-tauri/swift/Meeting.swift). Only text is kept. The
// main window records and saves, open or not; the pill over the other apps and
// the notes window show what it tells them and ask it for changes.

export const MEETING_SHORTCUT = "Alt+KeyM";
/** A recording nobody stopped ends by itself. */
const LONGEST = 3 * 60 * 60;
/** Fewer words than this were probably a mistake. */
const FEW_WORDS = 5;
const CARD_STAYS = 15_000;

export type Line = { id: string; who: "me" | "them"; text: string; /** Seconds of recording. */ at: number; to: number };
export type Meeting = {
  id: string;
  title: string;
  startedAt: number;
  /** How long was recorded, in all. */
  seconds: number;
  lines: Line[];
  /** Where it was stopped and resumed, in seconds. */
  pauses: number[];
};

export const meetings = createCollection<Meeting>("meetings");

export type Recorder = {
  phase: "idle" | "starting" | "recording" | "stopping";
  /** The meeting being recorded, or the one the card is about. */
  id?: string;
  /** When this part started, and what was recorded before it. */
  since: number;
  before: number;
  /** macOS is downloading the language. */
  preparing: boolean;
  /** Nothing was playing on the Mac so far. */
  quiet: boolean;
  card: null | "mistake" | { problem: string };
};
export const IDLE: Recorder = { phase: "idle", since: 0, before: 0, preparing: false, quiet: false, card: null };

/** What the desktop side hears. */
export type Heard =
  | { kind: "text"; who: Line["who"]; text: string; final: boolean; from: number; to: number }
  | { kind: "level"; who: Line["who"]; level: number }
  | { kind: "preparing"; on: boolean }
  | { kind: "error"; who: Line["who"]; text: string };

/** What the pill and the notes window ask for. */
export type Asked =
  | { do: "hello" | "start" | "stop" | "keep" | "discard" | "settings" }
  | { do: "open"; id?: string }
  | { do: "resume" | "delete"; id: string }
  | { do: "restore"; meeting: Meeting }
  | { do: "rename"; id: string; title: string };

const emit = async (event: string, payload: unknown) => (await import("@tauri-apps/api/event")).emit(event, payload);
export const askRecorder = (what: Asked) => void emit("meeting:ask", what);

const words = (s: string) => s.toLowerCase().normalize("NFKD").match(/[\p{L}\p{N}]+/gu) ?? [];

/** With speakers on, the microphone hears the others too. True when most of what
 * "me" said was being said by "them" at that time. */
export function isEcho(mine: Pick<Line, "text" | "at" | "to">, theirs: Pick<Line, "text" | "at" | "to">[]) {
  const said = words(mine.text);
  const near = theirs.filter((l) => l.at < mine.to + 2 && l.to > mine.at - 2).flatMap((l) => words(l.text));
  if (!said.length || !near.length) return false;
  const left = new Map<string, number>();
  for (const w of near) left.set(w, (left.get(w) ?? 0) + 1);
  let same = 0;
  for (const w of said) {
    const n = left.get(w) ?? 0;
    if (n) same++, left.set(w, n - 1);
  }
  return same / said.length >= 0.7;
}

/** Adds a line where it belongs, and leaves out what is an echo. */
export function withLine(lines: Line[], line: Line): Line[] {
  if (line.who === "me" && isEcho(line, lines.filter((l) => l.who === "them"))) return lines;
  const all = [...lines, line].sort((a, b) => a.at - b.at);
  if (line.who === "me") return all;
  const theirs = all.filter((l) => l.who === "them");
  return all.filter((l) => l.who === "them" || !isEcho(l, theirs));
}

/** Lines that follow each other from the same side. */
export function turns(m: Pick<Meeting, "lines" | "pauses">) {
  const out: { who: Line["who"]; lines: Line[]; paused: boolean }[] = [];
  for (const l of m.lines) {
    const last = out[out.length - 1];
    const before = last?.lines[last.lines.length - 1];
    const paused = !!before && m.pauses.some((p) => before.at < p && l.at >= p);
    if (last && last.who === l.who && !paused) last.lines.push(l);
    else out.push({ who: l.who, lines: [l], paused });
  }
  return out;
}

export const NAMES = { me: "You", them: "Others" } as const;

export function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const [h, m] = [Math.floor(s / 3600), Math.floor(s / 60) % 60];
  return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(s % 60).padStart(2, "0")}`;
}

export const asText = (m: Meeting) =>
  turns(m)
    .map((t) => `${NAMES[t.who]} (${clock(t.lines[0].at)}): ${t.lines.map((l) => l.text).join(" ")}`)
    .join("\n\n");

export const titleOf = (m: Meeting) => m.title || "New note";

/** The newest first. With `query`, those with all of its words. */
export function findMeetings(query = "") {
  const wanted = words(query);
  return [...meetings.all()]
    .sort((a, b) => b.startedAt - a.startedAt)
    .filter((m) => {
      const has = wanted.length ? new Set(words(`${m.title} ${m.lines.map((l) => l.text).join(" ")}`)) : null;
      return !has || wanted.every((w) => has.has(w));
    });
}

// Recording: only in the main window.

const recorder = createStore<Recorder>(IDLE);
let heardThem = false;
let newOne = false;
let cardTimer: ReturnType<typeof setTimeout> | undefined;

const language = () => (prefs.get().meetingLanguage === "auto" ? chatLanguage() : prefs.get().meetingLanguage);
const elapsed = () => recorder.get().before + (Date.now() - recorder.get().since) / 1000;

export async function initMeetings() {
  if (!isTauri || !isMainWindow) return;
  const { listen } = await import("@tauri-apps/api/event");
  // Left over when this window was reloaded.
  await call("meeting_stop");
  recorder.subscribe(() => void emit("meeting:state", recorder.get()));
  await listen<Heard>("meeting:heard", (e) => hear(e.payload));
  await listen<Asked>("meeting:ask", (e) => void answer(e.payload));
  await listen("desktop:meeting", toggle);
  await listen("desktop:tick", () => {
    if (recorder.get().phase === "recording" && elapsed() > LONGEST) void stop();
  });
  // Ready from the start, so it shows at once.
  await call("recorder_show", { at: null });

  const gs = await import("@tauri-apps/plugin-global-shortcut");
  let on = false;
  let spoken = prefs.get().meetingLanguage;
  const sync = async () => {
    const { meetingShortcut: want, meetingLanguage } = prefs.get();
    if (meetingLanguage !== spoken) {
      spoken = meetingLanguage;
      if (recorder.get().phase === "recording") void call("meeting_language", { language: language() });
    }
    if (want === on) return;
    on = want;
    try {
      if (want) await gs.register(MEETING_SHORTCUT, (e) => void (e.state === "Pressed" && toggle()));
      else await gs.unregister(MEETING_SHORTCUT);
    } catch (e) {
      // Another app may own the shortcut; the menu bar still starts it.
      console.warn("Meeting shortcut unavailable", e);
    }
  };
  prefs.subscribe(() => void sync());
  await sync();
}

function toggle() {
  const { phase } = recorder.get();
  if (phase === "idle") void start();
  else if (phase === "recording") void stop();
}

async function answer(a: Asked) {
  if (a.do === "hello") void emit("meeting:state", recorder.get());
  else if (a.do === "start") void start();
  else if (a.do === "resume") void start(a.id);
  else if (a.do === "stop") void stop();
  else if (a.do === "open") void openNotes(a.id);
  else if (a.do === "rename") meetings.update(a.id, { title: a.title });
  else if (a.do === "restore") meetings.add(a.meeting);
  else if (a.do === "delete") {
    if (recorder.get().phase === "idle" || recorder.get().id !== a.id) meetings.remove(a.id);
  } else if (a.do === "settings") {
    void call("permission_settings", { which: "screen" });
  } else {
    const { card, id } = recorder.get();
    if (a.do === "discard" && card === "mistake" && id) meetings.remove(id);
    closeCard();
  }
}

async function showPill() {
  const at = await call<[number, number]>("pointer_position");
  await call("recorder_show", { at });
}

async function start(resume?: string) {
  if (recorder.get().phase !== "idle") return;
  clearTimeout(cardTimer);
  const old = meetings.get(resume);
  if (resume && !old) return;
  const id = old?.id ?? crypto.randomUUID();
  const before = old?.seconds ?? 0;
  heardThem = false;
  newOne = !old;
  recorder.set({ ...IDLE, phase: "starting", id, before, since: Date.now() });
  void showPill().catch(console.error);
  try {
    await call("meeting_start", { language: language() });
  } catch (e) {
    recorder.set({ ...IDLE, card: { problem: String(e) } });
    cardTimer = setTimeout(closeCard, CARD_STAYS);
    return;
  }
  if (old) meetings.update(id, { pauses: [...old.pauses, before] });
  else meetings.add({ id, title: "", startedAt: Date.now(), seconds: 0, lines: [], pauses: [] });
  recorder.set({ phase: "recording", since: Date.now() });
  void call("desktop_recording", { on: true }).catch(console.warn);
}

async function stop() {
  if (recorder.get().phase !== "recording") return;
  const { id } = recorder.get();
  const seconds = elapsed();
  recorder.set({ phase: "stopping" });
  void call("desktop_recording", { on: false }).catch(console.warn);
  await call("meeting_stop").catch(console.error);
  // The last words come as events, which can arrive just after the answer.
  await new Promise((r) => setTimeout(r, 200));
  meetings.update(id, { seconds });
  const m = meetings.get(id);
  const few = newOne && !!m && m.lines.flatMap((l) => words(l.text)).length < FEW_WORDS;
  recorder.set({ ...IDLE, id, card: few ? "mistake" : null });
  cardTimer = setTimeout(closeCard, few ? CARD_STAYS : 300);
}

/** Back to the pill while it records. Otherwise, once that faded, its window
 * goes away too. */
function closeCard() {
  clearTimeout(cardTimer);
  const { card, phase } = recorder.get();
  if (card) recorder.set({ card: null });
  if (phase !== "idle") return;
  if (card) cardTimer = setTimeout(closeCard, 300);
  else void call("recorder_show", { at: null });
}

function hear(h: Heard) {
  const { id, before, quiet, phase } = recorder.get();
  if (h.kind === "preparing") return recorder.set({ preparing: h.on });
  if (h.kind === "error") return recorder.set({ card: { problem: h.text } });
  if (h.kind === "level") {
    if (h.who === "them" && h.level >= 0) heardThem = true;
    const now = !heardThem && phase === "recording" && Date.now() - recorder.get().since > 60_000;
    if (now !== quiet) recorder.set({ quiet: now });
    return;
  }
  if (!h.final || !h.text) return;
  const line: Line = { id: crypto.randomUUID(), who: h.who, text: h.text, at: before + h.from, to: before + h.to };
  meetings.update(id, (m) => ({ ...m, lines: withLine(m.lines, line), seconds: Math.max(m.seconds, line.to) }));
}

/** The notes window: on a meeting, or on all of them. */
export async function openNotes(id?: string) {
  if (!isTauri) return;
  const { WebviewWindow } = await import("@tauri-apps/api/webviewWindow");
  const { LogicalPosition } = await import("@tauri-apps/api/dpi");
  const open = await WebviewWindow.getByLabel("notes");
  if (open) {
    await emit("meeting:show", id ?? null);
    await open.unminimize();
    await open.show();
    return open.setFocus();
  }
  new WebviewWindow("notes", {
    url: `/?notes=${encodeURIComponent(id ?? "")}`,
    title: "Meetings",
    width: 500,
    height: 820,
    minWidth: 400,
    minHeight: 480,
    titleBarStyle: "overlay",
    hiddenTitle: true,
    trafficLightPosition: new LogicalPosition(16, 20),
  });
}
