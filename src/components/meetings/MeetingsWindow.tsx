import { Menu } from "@base-ui/react/menu";
import { CaretLeftIcon, CheckIcon, ClockIcon, CopyIcon, DotsThreeIcon, FileTextIcon, MagnifyingGlassIcon, PauseIcon, RecordIcon, TranslateIcon, TrashIcon, XIcon } from "@phosphor-icons/react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { prefs } from "../../lib/app";
import { useCollection } from "../../lib/db";
import { asText, askRecorder, clock, findMeetings, type Heard, isEcho, type Line, type Meeting, meetings, NAMES, type Recorder, titleOf, turns } from "../../lib/meetings";
import { useStore } from "../../lib/store";
import { toast, ToastProvider } from "../ui/Toast";
import { Bars } from "./RecorderPill";
import { useRecorder } from "./useRecorder";

export const notesParam = new URLSearchParams(location.search).get("notes");

const GREEN = "#3f8f6b";
const SERIF = { fontFamily: "ui-serif, 'New York', Georgia, serif" };
const ICON = "flex size-7 items-center justify-center rounded-[8px] text-ink-tertiary outline-none transition-colors duration-[var(--duration-fast)] hover:bg-hover hover:text-ink disabled:pointer-events-none disabled:opacity-40 data-[popup-open]:bg-hover";
const ROW = "flex h-8 cursor-default items-center gap-2.5 rounded-[10px] px-2 outline-none select-none data-[highlighted]:bg-hover";
const POPUP = "popover flex flex-col gap-0.5 rounded-[14px] bg-elevated p-[5px] text-x14 shadow-[var(--shadow-popover)] outline-none";

export const LANGUAGES = [
  { value: "auto", label: "Same as your chats" },
  { value: "en-US", label: "English" },
  { value: "pt-BR", label: "Português" },
  { value: "es-ES", label: "Español" },
  { value: "fr-FR", label: "Français" },
  { value: "de-DE", label: "Deutsch" },
  { value: "it-IT", label: "Italiano" },
  { value: "ja-JP", label: "日本語" },
];

type Saying = Partial<Record<Line["who"], Line>>;

/** Every meeting, and the transcript of one, live while it is recorded. */
export function MeetingsWindow() {
  const all = useCollection(meetings);
  const [id, setId] = useState(notesParam || undefined);
  const [saying, setSaying] = useState<Saying>({});
  const level = useRef(0);
  const before = useRef(0);
  const state = useRecorder({
    show: (x) => setId(x ?? undefined),
    heard: (h: Heard) => {
      if (h.kind === "level") level.current = Math.max(level.current, h.level);
      if (h.kind !== "text") return;
      const line = h.final || !h.text ? undefined : { id: h.who, who: h.who, text: h.text, at: before.current + h.from, to: before.current + h.to };
      setSaying((s) => ({ ...s, [h.who]: line }));
    },
  });
  before.current = state.before;
  const recording = state.phase === "idle" ? undefined : state.id;
  // A new recording comes on screen, and what was half said goes with the old one.
  useEffect(() => {
    setSaying({});
    if (recording) setId(recording);
  }, [recording]);

  const meeting = all.find((m) => m.id === id);
  return (
    <ToastProvider>
      {meeting ? (
        <Note key={meeting.id} m={meeting} state={state} saying={recording === meeting.id ? saying : {}} level={level} onBack={() => setId(undefined)} />
      ) : (
        <All state={state} onOpen={setId} />
      )}
    </ToastProvider>
  );
}

function All({ state, onOpen }: { state: Recorder; onOpen: (id: string) => void }) {
  const all = useCollection(meetings);
  const days = useMemo(() => {
    const out: { day: string; list: Meeting[] }[] = [];
    for (const m of findMeetings()) {
      const day = dayOf(m.startedAt);
      if (out[out.length - 1]?.day !== day) out.push({ day, list: [] });
      out[out.length - 1].list.push(m);
    }
    return out;
  }, [all]);
  return (
    <div className="flex h-full flex-col bg-pane">
      <div className="h-12 shrink-0" data-tauri-drag-region />
      <div className="flex items-center justify-between px-8 pb-5">
        <h1 className="m-0 text-x22 font-semibold tracking-tight text-ink">Meetings</h1>
        <button
          onClick={() => askRecorder({ do: "start" })}
          disabled={state.phase !== "idle"}
          className="flex h-8 items-center gap-2 rounded-[8px] bg-secondary px-3 text-x14 font-medium text-ink transition-colors hover:bg-secondary-hover disabled:opacity-50"
        >
          <RecordIcon size={16} />
          New note
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6">
        {days.map((d) => (
          <section key={d.day} className="mb-4">
            <h2 className="m-0 px-3 py-2 text-[12px] font-medium tracking-[0.06em] text-ink-secondary uppercase">{d.day}</h2>
            {d.list.map((m) => (
              <button key={m.id} onClick={() => onOpen(m.id)} className="flex w-full items-center gap-3 rounded-[12px] px-3 py-2.5 text-left outline-none transition-colors duration-[var(--duration-fast)] hover:bg-hover focus-visible:bg-hover">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-secondary text-ink-secondary">
                  <FileTextIcon size={17} />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-x14 text-ink">{titleOf(m)}</span>
                  <span className="truncate text-x13 text-ink-tertiary">
                    {state.phase !== "idle" && state.id === m.id ? "Recording" : time(m.startedAt)}
                    {m.lines[0] && ` · ${m.lines[0].text}`}
                  </span>
                </span>
              </button>
            ))}
          </section>
        ))}
        {!days.length && <p className="m-0 px-3 pt-16 text-center text-x14 text-ink-tertiary">Meetings you record are written down here. Press ⌥M in any app to start and to stop.</p>}
      </div>
    </div>
  );
}

function Note({ m, state, saying, level, onBack }: { m: Meeting; state: Recorder; saying: Saying; level: React.RefObject<number>; onBack: () => void }) {
  const mine = state.id === m.id;
  const on = mine && (state.phase === "recording" || state.phase === "starting");
  const ending = mine && state.phase === "stopping";
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [hidden, setHidden] = useState(false);

  // What is being said now, after what was said. An echo of the others isn't.
  const theirs = [...m.lines.filter((l) => l.who === "them"), ...(saying.them ? [saying.them] : [])];
  const live = [saying.them, saying.me && !isEcho(saying.me, theirs) ? saying.me : undefined].filter((l) => !!l).sort((a, b) => a.at - b.at);
  const groups = turns({ lines: [...m.lines, ...live], pauses: m.pauses });
  const q = query.trim().toLowerCase();
  const shown = q ? groups.map((g) => ({ ...g, lines: g.lines.filter((l) => l.text.toLowerCase().includes(q)) })).filter((g) => g.lines.length) : groups;

  // Follows the end unless the person scrolled up.
  const list = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  useLayoutEffect(() => {
    if (on && follow.current && list.current) list.current.scrollTop = list.current.scrollHeight;
  });

  const copy = () =>
    void navigator.clipboard.writeText(asText(m)).then(
      () => toast("Transcript copied", { type: "success" }),
      () => toast("Couldn't copy the transcript", { type: "error" }),
    );
  const remove = () => {
    askRecorder({ do: "delete", id: m.id });
    onBack();
    toast("Meeting deleted", { action: { label: "Undo", onClick: () => askRecorder({ do: "restore", meeting: m }) } });
  };

  return (
    <div className="flex h-full flex-col bg-pane">
      <div className="flex h-[52px] shrink-0 items-center justify-between pr-3 pl-[84px]" data-tauri-drag-region>
        <button aria-label="All meetings" title="All meetings" onClick={onBack} className="flex size-8 items-center justify-center rounded-[8px] bg-secondary text-ink transition-colors hover:bg-secondary-hover">
          <CaretLeftIcon size={14} weight="bold" />
        </button>
        <Menu.Root>
          <Menu.Trigger aria-label="More actions" className={`${ICON} size-8 text-ink`}>
            <DotsThreeIcon size={20} weight="bold" />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner side="bottom" align="end" sideOffset={4} className="z-40">
              <Menu.Popup className={`${POPUP} w-[180px]`}>
                <Menu.Item className={`${ROW} text-danger data-[disabled]:opacity-40`} disabled={on || ending} onClick={remove}>
                  <TrashIcon size={15} />
                  Delete
                </Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </div>

      <div className="shrink-0 px-8 pt-3">
        <Title m={m} />
        <span className="mt-2 inline-flex h-[26px] items-center rounded-[7px] px-2 text-x13 text-ink-secondary shadow-[inset_0_0_0_1px_var(--c-border-3)]">
          {dayOf(m.startedAt)}, {time(m.startedAt)}
        </span>
      </div>
      <div className="mt-2 flex shrink-0 border-b border-border-3 px-8">
        <span className="-mb-px flex h-11 items-center gap-1.5 border-b-2 border-ink text-x14 font-medium text-ink">
          {on && <Bars level={level} on className="bg-[#3f8f6b]" />}
          Transcript
        </span>
      </div>

      <div
        ref={list}
        onScroll={(e) => {
          const el = e.currentTarget;
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
        className="min-h-0 flex-1 overflow-y-auto px-8 pb-4"
      >
        <div className="sticky top-0 z-10 bg-pane pt-6">
          <div className="overflow-hidden rounded-[10px] bg-chrome">
            <div className="flex h-11 items-center gap-1 pr-2 pl-3">
              <ClockIcon size={16} className="mr-1 shrink-0 text-ink-secondary" />
              {searching ? (
                <input
                  autoFocus
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Escape" && (setSearching(false), setQuery(""))}
                  placeholder="Search transcript"
                  aria-label="Search transcript"
                  className="min-w-0 flex-1 bg-transparent text-x14 text-ink outline-none placeholder:text-ink-tertiary"
                />
              ) : (
                <span className="flex-1 text-x13 font-medium tracking-[0.06em] text-ink-secondary tabular-nums">{on ? <Timer state={state} /> : "TRANSCRIPT"}</span>
              )}
              <button
                aria-label="Search transcript"
                aria-pressed={searching}
                title="Search transcript"
                disabled={!m.lines.length}
                onClick={() => {
                  setSearching(!searching);
                  setQuery("");
                }}
                className={ICON}
              >
                {searching ? <XIcon size={15} /> : <MagnifyingGlassIcon size={16} />}
              </button>
              <Language />
              <button aria-label="Copy transcript" title="Copy transcript" disabled={!m.lines.length} onClick={copy} className={ICON}>
                <CopyIcon size={16} />
              </button>
            </div>
            {on && !hidden && (state.preparing || state.quiet) && (
              <div className="flex items-center gap-2 bg-hover py-1.5 pr-2 pl-3 text-x13 text-ink-secondary">
                <span className="flex-1">
                  {state.preparing ? (
                    "macOS is downloading this language. Nothing is lost meanwhile."
                  ) : (
                    <>
                      No sound from this Mac yet. On a call, allow Mellon to record system audio.{" "}
                      <button onClick={() => askRecorder({ do: "settings" })} className="text-ink underline underline-offset-2">
                        Open Settings
                      </button>
                    </>
                  )}
                </span>
                <button aria-label="Dismiss" onClick={() => setHidden(true)} className={ICON}>
                  <XIcon size={14} />
                </button>
              </div>
            )}
          </div>
        </div>

        {shown.map((g) => (
          <div key={g.lines[0].id}>
            {g.paused && <Pause />}
            <section className="mt-5">
              <h3 className="m-0 mb-1.5 text-[11px] font-semibold tracking-[0.06em] uppercase" style={{ color: g.who === "me" ? GREEN : "#8b6fd6" }}>
                {NAMES[g.who]}
              </h3>
              <div className="flex flex-col items-start gap-1">
                {g.lines.map((l) => (
                  <p key={l.id} title={clock(l.at)} className={`selectable m-0 rounded-[10px] bg-bubble px-3 py-2 text-x14 leading-5 ${live.includes(l) ? "line-in text-ink-tertiary" : "text-ink"}`}>
                    {l.text}
                  </p>
                ))}
              </div>
            </section>
          </div>
        ))}
        {!shown.length && <p className="m-0 pt-10 text-center text-x15 text-ink-secondary italic">{q ? "No matches" : on ? "Listening…" : "No transcript yet."}</p>}
        {!on && !ending && !q && m.lines.length > 0 && <Pause />}
      </div>

      <div className="shrink-0 px-8 pt-2 pb-6">
        {on && <p className="m-0 mb-3 text-center text-x13 text-ink-secondary">Always get consent when transcribing others.</p>}
        <button
          onClick={() => askRecorder(on ? { do: "stop" } : { do: "resume", id: m.id })}
          disabled={ending || (!on && state.phase !== "idle")}
          className="flex h-12 items-center gap-2.5 rounded-full bg-elevated px-4 text-x15 font-medium text-ink shadow-[0_0_0_1px_var(--c-border-3),0_2px_8px_rgb(0_0_0/0.04)] transition-[background-color,scale] duration-150 hover:bg-elevated-hover active:scale-[0.97] disabled:pointer-events-none"
        >
          {ending ? (
            <span className="size-3.5 animate-spin rounded-full border-2 border-[#3f8f6b] border-t-transparent" />
          ) : on ? (
            <span className="size-3.5 rounded-[3px]" style={{ background: GREEN }} />
          ) : (
            <RecordIcon size={18} weight="bold" color={GREEN} />
          )}
          {ending ? "Finishing up…" : on ? "Stop" : "Resume"}
        </button>
      </div>
    </div>
  );
}

function Title({ m }: { m: Meeting }) {
  const [text, setText] = useState(m.title);
  useEffect(() => {
    if (text.trim() === m.title) return;
    const t = setTimeout(() => askRecorder({ do: "rename", id: m.id, title: text.trim() }), 300);
    return () => clearTimeout(t);
  }, [text, m.id, m.title]);
  return (
    <input
      value={text}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      placeholder="New note"
      aria-label="Title"
      className="w-full bg-transparent text-[34px] leading-[44px] tracking-tight text-ink outline-none placeholder:text-ink-quaternary"
      style={SERIF}
    />
  );
}

function Timer({ state }: { state: Recorder }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(t);
  }, []);
  return <>{clock(state.before + (Date.now() - state.since) / 1000)}</>;
}

function Language() {
  const language = useStore(prefs, (s) => s.meetingLanguage);
  return (
    <Menu.Root>
      <Menu.Trigger aria-label="Language spoken" title="Language spoken" className={ICON}>
        <TranslateIcon size={16} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="bottom" align="end" sideOffset={4} className="z-40">
          <Menu.Popup className={`${POPUP} w-[200px]`}>
            {LANGUAGES.map((l) => (
              <Menu.Item key={l.value} className={ROW} onClick={() => prefs.set({ meetingLanguage: l.value })}>
                <span className="flex-1">{l.label}</span>
                {l.value === language && <CheckIcon size={14} weight="bold" />}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

const Pause = () => (
  <div className="mt-6 flex items-center gap-3 text-ink-quaternary">
    <span className="h-px flex-1 bg-border-3" />
    <PauseIcon size={12} />
    <span className="h-px flex-1 bg-border-3" />
  </div>
);

function dayOf(t: number) {
  const d = new Date(t);
  return d.toDateString() === new Date().toDateString() ? "Today" : d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}
const time = (t: number) => new Date(t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
