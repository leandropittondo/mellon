import {
  MicrophoneIcon,
  MicrophoneSlashIcon,
  PhoneDisconnectIcon,
} from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import type { Bot } from "../../lib/bots";
import { IslandCard } from "../ui/IslandCard";

const BARS = 28;

// Voice chat dock: grows out of the header pill. Audio is not wired yet, so the
// level meter animates a smoothed noise signal that drops while muted.
export function VoiceChat({
  open,
  bot,
  onEnd,
}: {
  open: boolean;
  bot: Bot;
  onEnd: () => void;
}) {
  const [muted, setMuted] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const barsRef = useRef<HTMLDivElement>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  useEffect(() => {
    if (!open) return;
    setSeconds(0);
    setMuted(false);
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onEnd();
    window.addEventListener("keydown", onKey);
    return () => {
      clearInterval(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onEnd]);

  useEffect(() => {
    if (!open) return;
    const levels = new Array(BARS).fill(0.1);
    let frame = 0;
    let raf = 0;
    const tick = () => {
      frame++;
      const speaking = Math.sin(frame / 40) > -0.2 && !mutedRef.current;
      const kids = barsRef.current?.children;
      for (let i = 0; i < BARS; i++) {
        const center = 1 - Math.abs(i - BARS / 2) / (BARS / 2);
        const target = speaking
          ? 0.15 + Math.random() * 0.85 * (0.35 + 0.65 * center)
          : 0.08;
        levels[i] += (target - levels[i]) * 0.18;
        const el = kids?.[i] as HTMLElement | undefined;
        if (el) el.style.transform = `scaleY(${levels[i].toFixed(3)})`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [open]);

  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <IslandCard
      open={open}
      bot={bot}
      subtitle={muted ? `Muted · ${time}` : `Listening · ${time}`}
      trailing={
        <>
          <button
            aria-label={muted ? "Unmute" : "Mute"}
            aria-pressed={muted}
            onClick={() => setMuted((m) => !m)}
            className={`flex size-7 items-center justify-center rounded-full transition-colors duration-[120ms] ${
              muted
                ? "bg-ink text-on-ink"
                : "bg-secondary text-ink hover:bg-secondary-hover"
            }`}
          >
            {muted ? (
              <MicrophoneSlashIcon size={14} weight="fill" />
            ) : (
              <MicrophoneIcon size={14} weight="fill" />
            )}
          </button>
          <button
            aria-label="End voice chat"
            onClick={onEnd}
            className="flex size-7 items-center justify-center rounded-full bg-[#e5483c] text-white transition-colors duration-[120ms] hover:bg-[#cf3d32]"
          >
            <PhoneDisconnectIcon size={14} weight="fill" />
          </button>
        </>
      }
    >
      <div
        ref={barsRef}
        className="flex h-10 items-center justify-center gap-[3px]"
        aria-hidden
      >
        {Array.from({ length: BARS }, (_, i) => (
          <span
            key={i}
            className="h-full w-[3px] origin-center rounded-full bg-ink-tertiary"
            style={{ transform: "scaleY(0.1)" }}
          />
        ))}
      </div>
    </IslandCard>
  );
}
