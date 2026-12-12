import { invoke } from "@tauri-apps/api/core";
import { emitTo } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useRef, useState } from "react";
import type { PickResult } from "../../lib/picker";

type Target = {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  kind: "element" | "window";
};
type Rect = { x: number; y: number; w: number; h: number };

const DRAG_THRESHOLD = 4;

// Full-monitor transparent window: highlights what is under the cursor, a click
// picks it, a drag picks an area, Esc cancels. All rects here are in window
// coordinates; `origin` converts to global screen points for the native side.
export function Picker() {
  const [target, setTarget] = useState<Target | null>(null);
  const [drag, setDrag] = useState<Rect | null>(null);
  const [axOff, setAxOff] = useState(false);
  const [busy, setBusy] = useState(false);
  const origin = useRef({ x: 0, y: 0 });
  const down = useRef<{ x: number; y: number } | null>(null);
  const pending = useRef<{ x: number; y: number } | null>(null);
  const inFlight = useRef(false);

  useEffect(() => {
    document.documentElement.classList.add("picker-root");
    const win = getCurrentWindow();
    (async () => {
      const [pos, scale] = await Promise.all([
        win.outerPosition(),
        win.scaleFactor(),
      ]);
      const l = pos.toLogical(scale);
      origin.current = { x: l.x, y: l.y };
      setAxOff(!(await invoke<boolean>("picker_access", { prompt: true })));
      await win.setFocus();
    })();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && finish(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function probe() {
    if (inFlight.current || !pending.current) return;
    const p = pending.current;
    pending.current = null;
    inFlight.current = true;
    try {
      const t = await invoke<Target | null>("element_at", {
        x: origin.current.x + p.x,
        y: origin.current.y + p.y,
      });
      setTarget(
        t
          ? { ...t, x: t.x - origin.current.x, y: t.y - origin.current.y }
          : null,
      );
    } finally {
      inFlight.current = false;
      if (pending.current) probe();
    }
  }

  async function finish(result: PickResult) {
    await emitTo("main", "picker:done", result);
    await getCurrentWindow().close();
  }

  async function capture(r: Rect, label: string) {
    const win = getCurrentWindow();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // Clamp to this monitor, then capture with our window out of the way.
    const x = Math.max(0, r.x);
    const y = Math.max(0, r.y);
    const w = Math.min(vw, r.x + r.w) - x;
    const h = Math.min(vh, r.y + r.h) - y;
    if (w < 4 || h < 4) return;
    setBusy(true);
    await win.hide();
    await new Promise((res) => setTimeout(res, 120));
    try {
      const dataUrl = await invoke<string>("capture_region", {
        x: origin.current.x + x,
        y: origin.current.y + y,
        w,
        h,
      });
      await finish({ dataUrl, label });
    } catch (err) {
      console.warn("capture failed", err);
      await finish(null);
    }
  }

  const box = drag ?? target;

  return (
    <div
      className="fixed inset-0 cursor-crosshair select-none"
      onMouseMove={(e) => {
        if (busy) return;
        if (down.current) {
          const dx = e.clientX - down.current.x;
          const dy = e.clientY - down.current.y;
          if (drag || Math.hypot(dx, dy) > DRAG_THRESHOLD) {
            setDrag({
              x: Math.min(e.clientX, down.current.x),
              y: Math.min(e.clientY, down.current.y),
              w: Math.abs(dx),
              h: Math.abs(dy),
            });
          }
          return;
        }
        pending.current = { x: e.clientX, y: e.clientY };
        probe();
      }}
      onMouseDown={(e) => {
        if (e.button === 0) down.current = { x: e.clientX, y: e.clientY };
      }}
      onMouseUp={() => {
        const d = drag;
        down.current = null;
        setDrag(null);
        if (d) capture(d, "Screen area");
        else if (target) capture(target, target.label);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        finish(null);
      }}
    >
      {/* Dim everything but the highlighted box. */}
      {box ? (
        <div
          className="pointer-events-none absolute rounded-[6px] border-2 border-[#1680f3] bg-[#1680f3]/10 transition-[left,top,width,height] duration-75 ease-out"
          style={{
            left: box.x,
            top: box.y,
            width: box.w,
            height: box.h,
            boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.12)",
          }}
        >
          {!drag && target?.label && (
            <span
              className="absolute left-0 max-w-[360px] truncate rounded-[6px] bg-[#1680f3] px-2 py-0.5 text-[12px] leading-[18px] font-medium text-white"
              style={
                box.y > 26
                  ? { bottom: "calc(100% + 4px)" }
                  : { top: 4, left: 4 }
              }
            >
              {target.label}
            </span>
          )}
          {drag && (
            <span className="absolute top-full left-0 mt-1 rounded-[6px] bg-black/70 px-1.5 text-[11px] leading-[18px] text-white tabular-nums">
              {Math.round(drag.w)} × {Math.round(drag.h)}
            </span>
          )}
        </div>
      ) : (
        <div className="pointer-events-none absolute inset-0 bg-black/[0.12]" />
      )}

      <div className="pointer-events-none absolute top-6 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1.5">
        <div className="rounded-full bg-[#1c1c1c]/90 px-4 py-2 text-[13px] text-white shadow-[0_10px_20px_-3px_rgb(0_0_0/0.25)] backdrop-blur-md">
          Click something to ask about it, or drag to select an area · Esc to
          cancel
        </div>
        {axOff && (
          <div className="rounded-full bg-[#1c1c1c]/80 px-3 py-1 text-[12px] text-white/80">
            Turn on Accessibility for Semibot in System Settings to pick single
            elements. Windows work now.
          </div>
        )}
      </div>
    </div>
  );
}
