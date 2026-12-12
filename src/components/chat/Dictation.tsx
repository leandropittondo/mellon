import { CheckIcon, WaveformIcon, XIcon } from "@phosphor-icons/react";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { Attachment } from "../../lib/bots";
import { toast } from "../ui/Toast";

type Recognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult:
    | ((e: {
        resultIndex: number;
        results: ArrayLike<
          ArrayLike<{ transcript: string }> & { isFinal: boolean }
        >;
      }) => void)
    | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

const SpeechRecognitionImpl: (new () => Recognition) | undefined =
  (window as unknown as { SpeechRecognition?: new () => Recognition })
    .SpeechRecognition ??
  (window as unknown as { webkitSpeechRecognition?: new () => Recognition })
    .webkitSpeechRecognition;

export const dictationSupported = !!SpeechRecognitionImpl;

const BARS = 36;

/**
 * Covers the composer while dictating: cancel, live level meter, timer and
 * confirm. Speech goes through the platform recognizer; the meter reads the
 * microphone when allowed and falls back to an idle shimmer.
 */
export function DictationBar({
  accent,
  accentText,
  onDone,
  onMemo,
  onCancel,
}: {
  accent: string;
  accentText: string;
  onDone: (text: string) => void;
  /** Keeps the recording itself: audio, level peaks and per-word times. */
  onMemo: (memo: Attachment) => void;
  onCancel: () => void;
}) {
  const [seconds, setSeconds] = useState(0);
  const [interim, setInterim] = useState("");
  const finalRef = useRef("");
  const recRef = useRef<Recognition | null>(null);
  const barsRef = useRef<HTMLDivElement>(null);
  const [canMemo, setCanMemo] = useState(false);
  const memoRef = useRef({
    recorder: null as MediaRecorder | null,
    chunks: [] as Blob[],
    startedAt: 0,
    peaks: [] as number[],
    wordTimes: [] as number[],
  });

  useEffect(() => {
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let raf = 0;
    const levels = new Array(BARS).fill(0.08);

    if (SpeechRecognitionImpl) {
      const rec = new SpeechRecognitionImpl();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = navigator.language;
      rec.onresult = (e) => {
        let live = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) finalRef.current += r[0].transcript;
          else live += r[0].transcript;
        }
        setInterim(live);
        // A word's time is when it was first heard, a beat before it is reported.
        const m = memoRef.current;
        const count = (finalRef.current + live).trim().split(/\s+/).filter(Boolean).length;
        const now = m.startedAt ? Math.max(0, (performance.now() - m.startedAt) / 1000 - 0.4) : 0;
        while (m.wordTimes.length < count) m.wordTimes.push(now);
      };
      rec.onerror = (e) => {
        if (e.error === "not-allowed")
          toast("Microphone access is off", {
            type: "error",
            description: "Allow it in System Settings > Privacy",
          });
      };
      recRef.current = rec;
      try {
        rec.start();
      } catch {
        // already started
      }
    }

    navigator.mediaDevices
      ?.getUserMedia({ audio: true })
      .then((s) => {
        stream = s;
        ctx = new AudioContext();
        analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        ctx.createMediaStreamSource(s).connect(analyser);
        if (typeof MediaRecorder !== "undefined") {
          const m = memoRef.current;
          const recorder = new MediaRecorder(s);
          recorder.ondataavailable = (e) => e.data.size && m.chunks.push(e.data);
          recorder.start(250);
          m.recorder = recorder;
          m.startedAt = performance.now();
          setCanMemo(true);
        }
      })
      .catch(() => {});

    const data = new Uint8Array(64);
    let frame = 0;
    const tick = () => {
      frame++;
      const kids = barsRef.current?.children;
      if (analyser) analyser.getByteFrequencyData(data);
      for (let i = 0; i < BARS; i++) {
        const target = analyser
          ? Math.min(1, 0.06 + (data[(i % 32) + 2] / 255) * 1.1)
          : 0.08 + 0.06 * Math.sin(frame / 12 + i / 2.5);
        levels[i] += (target - levels[i]) * 0.25;
        const el = kids?.[i] as HTMLElement | undefined;
        if (el) el.style.transform = `scaleY(${levels[i].toFixed(3)})`;
      }
      // One peak about every 100ms for the memo waveform.
      if (analyser && frame % 6 === 0) {
        let max = 0;
        for (let i = 2; i < 34; i++) max = Math.max(max, data[i]);
        memoRef.current.peaks.push(+(max / 255).toFixed(2));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      clearInterval(t);
      cancelAnimationFrame(raf);
      recRef.current?.abort();
      stream?.getTracks().forEach((tr) => tr.stop());
      ctx?.close();
    };
  }, []);

  const finish = () => {
    recRef.current?.stop();
    onDone((finalRef.current + interim).trim());
  };

  const finishMemo = () => {
    const m = memoRef.current;
    const recorder = m.recorder;
    if (!recorder) return;
    const duration = (performance.now() - m.startedAt) / 1000;
    const words = (finalRef.current + interim).trim().split(/\s+/).filter(Boolean);
    recRef.current?.stop();
    recorder.onstop = () => {
      const blob = new Blob(m.chunks, { type: recorder.mimeType || "audio/webm" });
      const reader = new FileReader();
      reader.onload = () =>
        onMemo({
          id: crypto.randomUUID(),
          name: "Voice memo",
          size: blob.size,
          type: blob.type,
          url: reader.result as string,
          memo: {
            duration,
            peaks: m.peaks,
            words: words.map((w, i) => ({ w, t: m.wordTimes[i] ?? duration })),
          },
        });
      reader.readAsDataURL(blob);
    };
    recorder.stop();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
      if (e.key === "Enter") {
        e.preventDefault();
        finish();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      className="absolute inset-0 z-10 flex items-center gap-2 rounded-[inherit] bg-elevated px-2"
    >
      <button
        aria-label="Cancel dictation"
        onClick={onCancel}
        className="composer-secondary"
      >
        <XIcon size={14} weight="bold" />
      </button>
      <div className="relative flex min-w-0 flex-1 items-center">
        <div
          ref={barsRef}
          aria-hidden
          className="flex h-6 flex-1 items-center justify-center gap-[3px] overflow-hidden"
        >
          {Array.from({ length: BARS }, (_, i) => (
            <span
              key={i}
              className="h-full w-[2px] shrink-0 origin-center rounded-full bg-ink-secondary"
              style={{ transform: "scaleY(0.08)" }}
            />
          ))}
        </div>
        {interim && (
          <span className="pointer-events-none absolute inset-x-0 truncate bg-elevated text-center text-x14 text-ink-tertiary">
            {interim}
          </span>
        )}
      </div>
      <span className="w-9 text-right text-x13 text-ink-tertiary tabular-nums">
        {time}
      </span>
      {canMemo && (
        <button
          aria-label="Attach as voice memo"
          title="Attach as voice memo"
          onClick={finishMemo}
          className="composer-secondary"
        >
          <WaveformIcon size={16} weight="bold" />
        </button>
      )}
      <button
        aria-label="Insert dictation"
        onClick={finish}
        className="composer-cta"
        style={
          {
            "--cta-fill": accent,
            "--cta-text": accentText,
          } as React.CSSProperties
        }
      >
        <CheckIcon size={14} weight="bold" />
      </button>
    </motion.div>
  );
}
