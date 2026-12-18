import { WarningIcon, XIcon } from "@phosphor-icons/react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { askRecorder, type Recorder } from "../../lib/meetings";
import { call } from "../../lib/tauri";
import { useRecorder } from "./useRecorder";

// Over every app while a meeting is recorded: a small bar that opens into the
// pill, with the voices in five bars and Stop. The rest of the pill opens the
// notes. Mellon's own window never has to.

/** Heights at rest and at the loudest, in pixels. */
const BARS = [
  [2, 5],
  [4, 10],
  [7, 14],
  [4, 10],
  [2, 5],
];

export function RecorderPill() {
  document.documentElement.classList.add("picker-root");
  const level = useRef(0);
  const state = useRecorder({
    heard: (h) => {
      if (h.kind === "level") level.current = Math.max(level.current, h.level);
    },
  });
  const box = useRef<HTMLDivElement>(null);
  // The window is as big as what it shows, so the rest of the screen can be clicked.
  useLayoutEffect(() => {
    const node = box.current;
    if (!node) return;
    const watch = new ResizeObserver(() => void call("recorder_fit", { w: Math.ceil(node.offsetWidth), h: Math.ceil(node.offsetHeight) }).catch(() => {}));
    watch.observe(node);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={box} className="w-max">
      {state.card ? <Card card={state.card} recording={state.phase === "recording"} /> : <Pill phase={state.phase} level={level} />}
    </div>
  );
}

function Pill({ phase, level }: { phase: Recorder["phase"]; level: React.RefObject<number> }) {
  const on = phase === "recording";
  return (
    <div className="flex h-[52px] w-[90px] items-end justify-center pb-2.5">
      <div data-phase={phase} className="recorder-pill relative overflow-hidden rounded-full bg-black/50 shadow-[0_0_0_1px_rgb(255_255_255/0.28)] transition-colors hover:bg-black">
        <button aria-label="Open the notes" onClick={() => askRecorder({ do: "open" })} className="recorder-in absolute inset-0 flex items-center pl-3 outline-none">
          <Bars level={level} on={on} />
        </button>
        <button
          aria-label="Stop recording"
          disabled={!on}
          onClick={() => askRecorder({ do: "stop" })}
          className={`recorder-in absolute top-[5px] right-[5px] flex size-[19px] items-center justify-center rounded-full bg-white/25 transition-[opacity,background-color,scale] duration-150 outline-none hover:bg-white/40 active:scale-90 ${on ? "" : "opacity-0"}`}
        >
          <span className="size-2 rounded-[2px] bg-white" />
        </button>
      </div>
    </div>
  );
}

/** Rises at once and falls slowly, as a voice does. */
export function Bars({ level, on, className = "bg-white" }: { level: React.RefObject<number>; on: boolean; className?: string }) {
  const el = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let frame = 0;
    let shown = 0;
    const draw = (t: number) => {
      shown = level.current > shown ? shown + (level.current - shown) * 0.5 : shown * 0.9;
      level.current *= 0.8;
      [...(el.current?.children ?? [])].forEach((b, i) => {
        const [rest, loud] = BARS[i];
        const sway = 0.75 + 0.25 * Math.sin(t / 90 + i * 1.9);
        (b as HTMLElement).style.height = `${rest + (loud - rest) * (on ? shown : 0) * sway}px`;
      });
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [on, level]);
  return (
    <span ref={el} aria-hidden className={`flex h-3.5 items-center gap-[2px] transition-opacity duration-200 ${on ? "" : "opacity-50"}`}>
      {BARS.map(([rest], i) => (
        <span key={i} className={`w-[2px] rounded-[1px] ${className}`} style={{ height: rest }} />
      ))}
    </span>
  );
}

function Card({ card, recording }: { card: NonNullable<Recorder["card"]>; recording: boolean }) {
  const mistake = card === "mistake";
  return (
    <div className="p-3">
      <div role="alert" className="recorder-card w-[420px] rounded-[24px] bg-black p-5 text-[14px] leading-5 text-white">
        <div className="flex items-center gap-2.5">
          <WarningIcon size={17} className="shrink-0 text-[#e9b949]" />
          <span className="flex-1 font-medium">{mistake ? "Started by mistake?" : recording ? "Part of this meeting isn't transcribed" : "Couldn't start recording"}</span>
          <button aria-label="Dismiss" onClick={() => askRecorder({ do: "keep" })} className="flex size-7 items-center justify-center rounded-full shadow-[inset_0_0_0_1.5px_rgb(255_255_255/0.4)] transition-colors hover:bg-white/15">
            <XIcon size={13} weight="bold" />
          </button>
        </div>
        <p className="m-0 mt-2.5 text-white/65">{mistake ? "Only a few words were captured. Keep this meeting or discard it." : card.problem}</p>
        {mistake && (
          <div className="mt-4 flex justify-end gap-2">
            <button onClick={() => askRecorder({ do: "discard" })} className="h-8 rounded-[8px] bg-white/12 px-3 font-medium transition-colors hover:bg-white/20">
              Discard
            </button>
            <button onClick={() => askRecorder({ do: "keep" })} className="h-8 rounded-[8px] bg-[#f1eee6] px-3 font-medium text-[#1c1c1c] transition-colors hover:bg-white">
              Keep
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
