import { XIcon } from "@phosphor-icons/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { setMascot } from "../../lib/mascot";
import type { Fly, Mark, Place, TalkState } from "../../lib/talk";
import { call } from "../../lib/tauri";
import { BotAvatar } from "../BotAvatar";

// The two windows on top of every app while a Bot is asked from anywhere: the
// Bot with what it draws, and the pill with its words. talk.ts runs them.

export const overlayName = new URLSearchParams(location.search).get("overlay");

export function Overlay() {
  document.documentElement.classList.add("picker-root");
  return overlayName === "buddy" ? <Buddy /> : <Pill />;
}

const send = (event: string, payload?: unknown) => void import("@tauri-apps/api/event").then((m) => m.emit(event, payload));

/** Follows events of talk.ts while the window lives. */
function useEvents(handlers: Record<string, (payload: never) => void>) {
  const ref = useRef(handlers);
  ref.current = handlers;
  useEffect(() => {
    let off: (() => void)[] = [];
    let gone = false;
    void import("@tauri-apps/api/event").then(async ({ listen, emit }) => {
      off = await Promise.all(Object.keys(ref.current).map((name) => listen(name, (e) => ref.current[name](e.payload as never))));
      if (gone) off.forEach((f) => f());
      else void emit("talk:hello");
    });
    return () => {
      gone = true;
      off.forEach((f) => f());
    };
  }, []);
}

const MASCOT = { listening: "listening", thinking: "thinking", working: "writing", asking: "waiting", done: "finished", failed: "failed" } as const;

function useTalk() {
  const [state, setState] = useState<TalkState>(null);
  // The last one stays while it fades.
  const last = useRef<TalkState>(null);
  if (state) last.current = state;
  return {
    state,
    last: state ?? last.current,
    show: (s: TalkState) => {
      setState(s);
      if (s) setMascot(s.bot.id, MASCOT[s.phase]);
    },
  };
}

const SIZE = 44;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
type Point = { x: number; y: number };

/** The Bot: next to the person's pointer until it has something to do, then in
 * an arc to each place, after the flight of Freefall's companion (MIT). */
function Buddy() {
  const { state, last, show } = useTalk();
  const [marks, setMarks] = useState<Mark[]>([]);
  const [label, setLabel] = useState("");
  const [pulse, setPulse] = useState<(Point & { id: number }) | null>(null);
  const [place, setPlace] = useState<Place>({ x: 0, y: 0, w: 0, h: 0 });
  const el = useRef<HTMLDivElement>(null);
  const at = useRef<Point>({ x: 0, y: 0 });
  const origin = useRef<Place>(place);
  const follows = useRef(true);
  const flight = useRef(0);

  const put = (p: Point, tilt = 0) => {
    at.current = p;
    if (el.current) el.current.style.transform = `translate(${p.x - origin.current.x + 10}px, ${p.y - origin.current.y + 8}px) rotate(${tilt}deg)`;
  };

  const flyTo = (to: Point, done?: () => void) => {
    cancelAnimationFrame(flight.current);
    const from = at.current;
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const far = Math.hypot(dx, dy);
    if (reduced.matches || far < 2) {
      put(to);
      return done?.();
    }
    const ms = Math.min(420, 150 + far * 0.25);
    const lift = Math.min(90, far * 0.18);
    const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 - lift };
    const start = performance.now();
    const frame = (t: number) => {
      const u = Math.min(1, (t - start) / ms);
      const e = u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2;
      const [a, b, c] = [(1 - e) ** 2, 2 * (1 - e) * e, e * e];
      put({ x: a * from.x + b * mid.x + c * to.x, y: a * from.y + b * mid.y + c * to.y }, Math.sin(Math.PI * u) * Math.max(-16, Math.min(16, dx / 18)));
      if (u < 1) flight.current = requestAnimationFrame(frame);
      else done?.();
    };
    flight.current = requestAnimationFrame(frame);
  };

  useEvents({
    "talk:state": show,
    "talk:clear": () => setMarks([]),
    "talk:mark": (m: Mark) => setMarks((all) => [...all, m]),
    "talk:fly": (f: Fly) => {
      origin.current = f.place;
      setPlace(f.place);
      setLabel(f.label ?? "");
      follows.current = !f.to;
      if (!f.to) return;
      const to = f.to;
      flyTo(to, () => f.press && setPulse({ ...to, id: performance.now() }));
    },
  });

  // Next to the pointer while nothing else is asked of it.
  const visible = !!state;
  useEffect(() => {
    if (!visible) return;
    let first = true;
    let asking = false;
    const t = setInterval(async () => {
      if (!follows.current || asking) return;
      asking = true;
      const [x, y] = await call<[number, number]>("pointer_position").catch(() => [at.current.x, at.current.y]);
      asking = false;
      if (!follows.current) return;
      const p = at.current;
      put(first ? { x, y } : { x: p.x + (x - p.x) * 0.45, y: p.y + (y - p.y) * 0.45 });
      first = false;
    }, 16);
    return () => clearInterval(t);
  }, [visible]);

  const local = (p: Point) => ({ x: p.x - place.x, y: p.y - place.y });
  const color = last?.bot.accent.startsWith("var") ? "#1680f3" : (last?.bot.accent ?? "#1680f3");
  return (
    <div className={`pointer-events-none fixed inset-0 overflow-hidden transition-opacity duration-200 ${state ? "opacity-100" : "opacity-0"}`}>
      <Marks marks={marks} local={local} color={color} />
      {pulse && (
        <span
          key={pulse.id}
          onAnimationEnd={() => setPulse(null)}
          className="talk-pulse absolute size-7 rounded-full border-2"
          style={{ left: local(pulse).x - 14, top: local(pulse).y - 14, borderColor: color }}
        />
      )}
      <div ref={el} className="absolute top-0 left-0 will-change-transform">
        {/* Light behind it, so a dark Bot shows on a dark window. */}
        <div className="flex items-end gap-1.5" style={{ filter: "drop-shadow(0 0 1px rgb(255 255 255 / 0.9)) drop-shadow(0 3px 8px rgb(0 0 0 / 0.35))" }}>
          {last && <BotAvatar bot={last.bot} size={SIZE} />}
          {label && state && state.phase !== "listening" && <Tag color={color}>{label}</Tag>}
        </div>
      </div>
    </div>
  );
}

function Tag({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span className="mb-1 max-w-[240px] truncate rounded-full px-2.5 py-1 text-[12px] leading-4 font-medium text-white" style={{ background: color }}>
      {children}
    </span>
  );
}

function Marks({ marks, local, color }: { marks: Mark[]; local: (p: Point) => Point; color: string }) {
  return (
    <>
      <svg className="absolute inset-0 size-full" fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        {marks.map((m, i) => {
          const p = local(m);
          if (m.kind === "box") return <rect key={i} className="talk-mark" x={p.x - 4} y={p.y - 4} width={m.w + 8} height={m.h + 8} rx="8" />;
          if (m.kind !== "arrow") return null;
          const to = local({ x: m.x2, y: m.y2 });
          const bend = { x: (p.x + to.x) / 2 + (to.y - p.y) * 0.18, y: (p.y + to.y) / 2 - (to.x - p.x) * 0.18 };
          const a = Math.atan2(to.y - bend.y, to.x - bend.x);
          const wing = (d: number) => `${to.x - 13 * Math.cos(a + d)} ${to.y - 13 * Math.sin(a + d)}`;
          return <path key={i} className="talk-mark" d={`M${p.x} ${p.y}Q${bend.x} ${bend.y} ${to.x} ${to.y}M${wing(0.5)}L${to.x} ${to.y}L${wing(-0.5)}`} />;
        })}
      </svg>
      {marks.map((m, i) => {
        const p = local(m);
        if (m.kind === "step")
          return (
            <span key={i} className="talk-mark absolute flex items-center gap-1.5" style={{ left: p.x - 12, top: p.y - 12 }}>
              <span className="flex size-6 items-center justify-center rounded-full text-[13px] font-semibold text-white shadow-[0_0_0_2px_#fff]" style={{ background: color }}>
                {m.k}
              </span>
              {m.label && <Tag color={color}>{m.label}</Tag>}
            </span>
          );
        if (!m.label) return null;
        const under = m.kind === "box" ? { left: p.x - 4, top: p.y + m.h + 8 } : { left: p.x, top: p.y + 6 };
        return (
          <span key={i} className="talk-mark absolute flex" style={under}>
            <Tag color={color}>{m.label}</Tag>
          </span>
        );
      })}
    </>
  );
}

/** What it heard, what it does, what it asks. */
function Pill() {
  const { state, last, show } = useTalk();
  const box = useRef<HTMLDivElement>(null);
  const meter = useRef<HTMLDivElement>(null);
  useEvents({
    "talk:state": show,
    "voice:level": (v: number) => {
      [...(meter.current?.children ?? [])].forEach((b, i) => {
        (b as HTMLElement).style.transform = `scaleY(${Math.max(0.15, v * [0.6, 1, 0.75, 0.9][i])})`;
      });
    },
  });
  // The window is as big as what it shows, so the rest of the screen can be
  // clicked.
  useLayoutEffect(() => {
    const node = box.current;
    if (!node) return;
    const fit = () => void call("overlay_pill", { w: Math.ceil(node.offsetWidth), h: Math.ceil(node.offsetHeight) }).catch(() => {});
    const watch = new ResizeObserver(fit);
    watch.observe(node);
    return () => watch.disconnect();
  }, []);

  const phase = last?.phase;
  const over = phase === "done" || phase === "failed";
  return (
    <div ref={box} className={`w-max p-3 transition-opacity duration-200 ${state ? "opacity-100" : "opacity-0"}`}>
      <div className="w-max max-w-[440px] min-w-[180px] rounded-[20px] bg-[#1c1c1c] text-[14px] leading-5 text-white shadow-[0_4px_12px_rgb(0_0_0/0.35)]">
        {last && (
          <div className="flex items-start gap-2.5 py-2 pr-2 pl-4">
            {phase === "listening" ? (
              <div ref={meter} aria-hidden className="flex h-7 shrink-0 items-center gap-[3px]">
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className="h-4 w-[3px] rounded-full bg-white" style={{ transform: "scaleY(0.15)" }} />
                ))}
              </div>
            ) : (
              <span className={`mt-2.5 size-2 shrink-0 rounded-full ${phase === "done" ? "bg-[#3fa266]" : phase === "failed" ? "bg-[#ff5d68]" : phase === "asking" ? "bg-[#ffaf38]" : "animate-pulse bg-[#2a92fe]"}`} />
            )}
            <div role="status" className="max-h-[320px] min-w-0 flex-1 overflow-y-auto py-1 break-words whitespace-pre-wrap">
              {last.text}
            </div>
            {over ? (
              <button aria-label="Close" onClick={() => send("talk:close")} className="flex size-7 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-white/15">
                <XIcon size={12} weight="bold" />
              </button>
            ) : (
              phase !== "listening" &&
              phase !== "asking" && (
                <button onClick={() => send("computer:stop")} className="h-7 shrink-0 rounded-full bg-white/15 px-3 text-[13px] font-medium whitespace-nowrap transition-colors hover:bg-white/25">
                  Stop (Esc)
                </button>
              )
            )}
          </div>
        )}
        {last?.ask && (
          <div className="px-4 pb-3">
            <p className="m-0 max-h-[200px] overflow-y-auto break-words whitespace-pre-wrap text-white/75">{last.ask.detail}</p>
            {last.ask.image && <img src={last.ask.image} alt="" className="mt-2 max-h-[180px] rounded-lg" />}
            <div className="mt-3 flex justify-end gap-2">
              <button onClick={() => send("talk:answer", false)} className="h-8 rounded-full bg-white/15 px-3.5 font-medium transition-colors hover:bg-white/25">
                Don't allow
              </button>
              <button onClick={() => send("talk:answer", true)} className="h-8 rounded-full bg-white px-3.5 font-medium text-[#1c1c1c] transition-colors hover:bg-white/85">
                {last.ask.allow}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
