import { PauseIcon, PlayIcon, TextAlignLeftIcon } from "@phosphor-icons/react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Attachment } from "../../lib/bots";

const BARS = 44;
const clock = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Peaks resampled to a fixed bar count (max of each bucket). */
function resample(peaks: number[], n: number) {
  if (!peaks.length) return Array.from({ length: n }, () => 0.12);
  return Array.from({ length: n }, (_, i) => {
    const from = Math.floor((i * peaks.length) / n);
    const to = Math.max(from + 1, Math.floor(((i + 1) * peaks.length) / n));
    return Math.max(0.12, ...peaks.slice(from, to));
  });
}

/**
 * Sent voice memo: play/pause, a waveform that doubles as a scrubber, and the
 * transcript, where clicking a word jumps playback to when it was said.
 */
export function VoiceMemoCard({ a }: { a: Attachment }) {
  const memo = a.memo!;
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [showText, setShowText] = useState(false);
  const bars = useMemo(() => resample(memo.peaks, BARS), [memo.peaks]);
  const duration = Math.max(memo.duration, 0.1);

  // timeupdate fires only ~4x a second; rAF keeps the playhead and word in step.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      setTime(audio.current?.currentTime ?? 0);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const seek = (t: number, play = false) => {
    const el = audio.current;
    if (!el) return;
    el.currentTime = Math.max(0, Math.min(duration - 0.05, t));
    setTime(el.currentTime);
    if (play) el.play().catch(() => {});
  };
  const toggle = () => {
    const el = audio.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => {});
    else el.pause();
  };

  let current = -1;
  for (let i = 0; i < memo.words.length; i++)
    if (memo.words[i].t <= time + 0.05) current = i;
  const progress = time / duration;

  return (
    <div className="w-[300px] rounded-2xl bg-elevated p-2 shadow-[0_0_0_0.5px_var(--c-border-2)]">
      <audio
        ref={audio}
        src={a.url}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setTime(0);
        }}
      />
      <div className="flex items-center gap-2.5">
        <button
          aria-label={playing ? "Pause voice memo" : "Play voice memo"}
          onClick={toggle}
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-on-ink transition-transform duration-[120ms] active:scale-[0.92]"
        >
          {playing ? (
            <PauseIcon size={15} weight="fill" />
          ) : (
            <PlayIcon size={15} weight="fill" />
          )}
        </button>
        <div
          role="slider"
          tabIndex={0}
          aria-label="Voice memo position"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(time)}
          onPointerDown={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            seek(((e.clientX - r.left) / r.width) * duration);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") seek(time + 2);
            if (e.key === "ArrowLeft") seek(time - 2);
          }}
          className="flex h-9 min-w-0 flex-1 cursor-pointer items-center gap-[2px] rounded-md outline-none focus-visible:shadow-[0_0_0_2px_var(--c-accent)]"
        >
          {bars.map((v, i) => (
            <span
              key={i}
              className="w-[2px] flex-1 rounded-full transition-colors duration-100"
              style={{
                height: `${Math.round(v * 100)}%`,
                background:
                  i / BARS < progress
                    ? "var(--c-ink)"
                    : "var(--c-ink-quaternary)",
              }}
            />
          ))}
        </div>
        <span className="w-8 shrink-0 text-right text-x13 text-ink-tertiary tabular-nums">
          {clock(playing || time > 0 ? time : duration)}
        </span>
        {memo.words.length > 0 && (
          <button
            aria-label={showText ? "Hide transcript" : "Show transcript"}
            aria-pressed={showText}
            onClick={() => setShowText((v) => !v)}
            className={`flex size-7 shrink-0 items-center justify-center rounded-full transition-colors duration-[120ms] hover:bg-hover ${showText ? "bg-hover text-ink" : "text-ink-tertiary"}`}
          >
            <TextAlignLeftIcon size={14} />
          </button>
        )}
      </div>
      <div className={`collapse-grid ${showText ? "open" : ""}`}>
        <div className="min-h-0 overflow-hidden">
          <p className="selectable m-0 px-1 pt-2 pb-1 text-x14 leading-[21px] text-ink-secondary">
            {memo.words.map((word, i) => (
              <span
                key={i}
                role="button"
                tabIndex={showText ? 0 : -1}
                onClick={() => seek(word.t, true)}
                onKeyDown={(e) => e.key === "Enter" && seek(word.t, true)}
                className={`cursor-pointer rounded-[4px] px-[1px] transition-colors duration-150 hover:bg-hover ${
                  i === current && (playing || time > 0)
                    ? "bg-accent-soft text-ink"
                    : i <= current
                      ? "text-ink"
                      : ""
                }`}
              >
                {word.w}{" "}
              </span>
            ))}
          </p>
        </div>
      </div>
    </div>
  );
}
