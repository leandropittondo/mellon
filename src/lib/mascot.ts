import { useEffect, useRef, type RefObject } from "react";
import { createStore, useStore } from "./store";
import { CLIPS, FIDGETS, REST, mix, sample, type Clip, type Pose } from "./mascotClips";
import type { SolidShape } from "./mascotSolids";

// Avatar face and lifecycle. Each eye is a stroked curve with round caps, so
// every expression is the same three points plus a width and they tween into
// each other. The face rides on a sphere inside the body, so turning the head
// slides and narrows the eyes like on a solid. Timings: expression morph 0.28s,
// 0.35s bridge between poses, blink every 2.8-6.5s over 0.26s, gaze held 2.5s
// after the last pointer move, finished/failed rest after 8s, waking held
// 1.6s. Body motion is in mascotClips.ts; glyph animation in index.css.

export type EyesMode = "hover" | "always";

export type Expression =
  | "neutral"
  | "happy"
  | "surprised"
  | "scared"
  | "sad"
  | "sleepy"
  | "squinted"
  | "calm"
  | "inspecting"
  | "confused"
  // Glyph faces: the eyes turn into part of an animated figure.
  | "dots"
  | "dot"
  | "wave"
  | "bang"
  | "none";

export type MascotState =
  | "idle"
  | "listening"
  | "thinking"
  | "streaming"
  | "searching"
  | "waiting"
  | "dictating"
  | "blocked"
  | "finished"
  | "failed"
  | "sleeping"
  | "waking"
  | "sending"
  | "receiving"
  | "uploading"
  | "writing"
  | "alerting"
  | "scared";

export const MASCOT_STATES: MascotState[] = [
  "idle",
  "listening",
  "thinking",
  "streaming",
  "searching",
  "waiting",
  "dictating",
  "blocked",
  "finished",
  "failed",
  "sleeping",
  "waking",
  "sending",
  "receiving",
  "uploading",
  "writing",
  "alerting",
  "scared",
];

const FACE_OF: Record<MascotState, Expression> = {
  idle: "neutral",
  listening: "calm",
  thinking: "dots",
  streaming: "neutral",
  searching: "dot",
  waiting: "none",
  dictating: "wave",
  blocked: "confused",
  finished: "happy",
  failed: "sad",
  sleeping: "sleepy",
  waking: "surprised",
  sending: "dot",
  receiving: "dot",
  uploading: "none",
  writing: "none",
  alerting: "bang",
  scared: "scared",
};

// [x0, y0, cx, cy, x1, y1, width] around the eye's center, on the 32 grid.
type Eye = [number, number, number, number, number, number, number];
const cap = (half: number, w: number, dx = 0, dy = 0): Eye => [
  dx,
  dy - half,
  dx,
  dy,
  dx,
  dy + half,
  w,
];
const DOT = 0.01;

// `r` defaults to `l` mirrored, so offsets and tilts point toward the nose.
const FACES: Record<Expression, { l: Eye; r?: Eye }> = {
  // At rest the eyes smile: upturned arcs. Finished smiles wider.
  neutral: { l: [-1.6, 0.9, 0, -2.1, 1.6, 0.9, 2.5] },
  happy: { l: [-1.9, 1.2, 0, -3, 1.9, 1.2, 2.8] },
  surprised: { l: cap(0.6, 4.9) },
  // Wide, tall eyes: readable even on a small avatar.
  scared: { l: cap(1.5, 5.4) },
  sad: { l: [0.7, -0.75, 0, 0.5, -0.7, 1.75, 3] },
  sleepy: { l: [-1.5, 0.4, 0, 1.7, 1.5, 0.4, 1.5] },
  squinted: { l: [-1.4, 0, 0, 0, 1.4, 0, 2.9] },
  calm: { l: [-0.3, 0, 0, 0, 0.3, 0, 4.3] },
  inspecting: { l: cap(DOT, 4.8), r: cap(DOT, 3.3) },
  confused: { l: [-1.3, 0.3, 0, 0, 1.3, -0.3, 2.6], r: cap(2.1, 3.6, 0, -0.4) },
  dots: { l: cap(DOT, 3.4) },
  dot: { l: cap(DOT, 3.8, 3.15) },
  wave: { l: cap(DOT, 2.6, 1.15) },
  none: { l: cap(DOT, 0, 3.15) },
  // An exclamation mark: one eye becomes the bar, the other the dot under it.
  bang: { l: cap(2.3, 2.7, 3.15, -1.6), r: cap(DOT, 2.9, -3.15, 4.3) },
};

const mirror = (e: Eye): Eye => [-e[0], e[1], -e[2], e[3], -e[4], e[5], e[6]];
const eyeOf = (x: Expression, side: Side) => (side === "l" ? FACES[x].l : (FACES[x].r ?? mirror(FACES[x].l)));
const n = (v: number) => +v.toFixed(2);
const pathOf = (e: Eye) => `M${n(e[0])} ${n(e[1])}Q${n(e[2])} ${n(e[3])} ${n(e[4])} ${n(e[5])}`;

// The engine can also turn a solid (see mascotSolids.ts): a stack of outlines at
// different depths placed by one rotation. With no solid the face moves flat.
type Side = "l" | "r";
/** Half thickness of the body on the 32 grid, or null for the ball. */
export type Depth = number | null;
const RADIUS = 12;
const FACE_Y = -1.1;
const EYE_AT: Record<Side, number> = { l: -3.15, r: 3.15 };
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Transform of each slice of a solid for a head turn, back to front. */
export function sliceTransforms(pitch: number, yaw: number, solid: SolidShape) {
  const a = rad(yaw);
  const p = rad(pitch);
  const m = [Math.cos(a), -Math.sin(a) * Math.sin(p), 0, Math.cos(p)].map((v) => +v.toFixed(4)).join(" ");
  return solid.at.map((t) => {
    const z = t * solid.depth;
    return `matrix(${m} ${n(16 + z * Math.sin(a))} ${n(16 + z * Math.cos(a) * Math.sin(p))})`;
  });
}

function onSolid(depth: Depth, x0: number, y0: number, pitch: number, yaw: number) {
  const a = rad(yaw);
  const p = rad(pitch);
  // Depth of the face under this point: the ball's surface, or the front of a solid.
  const z0 = depth ?? Math.sqrt(RADIUS * RADIUS - x0 * x0 - y0 * y0);
  const x = x0 * Math.cos(a) + z0 * Math.sin(a);
  const z1 = -x0 * Math.sin(a) + z0 * Math.cos(a);
  const y = y0 * Math.cos(p) + z1 * Math.sin(p);
  const z = -y0 * Math.sin(p) + z1 * Math.cos(p);
  if (depth !== null) {
    // The front of a solid narrows evenly and is gone once it turns away.
    const facing = Math.cos(a) * Math.cos(p);
    return {
      x,
      y,
      fx: Math.max(0, Math.cos(a)),
      fy: Math.max(0, Math.cos(p)),
      alpha: Math.max(0, Math.min(1, facing * 6)),
    };
  }
  const front = Math.max(z, 0);
  return {
    x,
    y,
    fx: front / Math.hypot(x, front || 1),
    fy: front / Math.hypot(y, front || 1),
    alpha: Math.max(0, Math.min(1, (z / RADIUS) * 5)),
  };
}
const eyeTransform = (depth: Depth, side: Side, pose: Pose) => {
  const e = onSolid(depth, EYE_AT[side], FACE_Y, pose.rot[0], pose.rot[1]);
  return { transform: `translate(${n(16 + e.x)} ${n(16 + e.y)}) scale(${n(e.fx)} ${n(e.fy)})`, opacity: n(e.alpha) };
};
const allTransform = (p: Pose) =>
  `translate(${n(p.pos[0] * 32)} ${n(-p.pos[1] * 32)}) rotate(${n(p.rot[2])} 16 16) translate(16 29) scale(${n(p.scl[0])} ${n(p.scl[1])}) translate(-16 -29)`;

const firstPose = (state: MascotState) => {
  const clip = CLIPS[state];
  return clip ? sample(clip, clip.loop ? 0 : clip.dur) : REST;
};

/** Attributes for the first paint, before the engine takes over. */
export function firstPaint(state: MascotState, solid: SolidShape | null) {
  const pose = state === "finished" || state === "waking" ? REST : firstPose(state);
  const eye = (side: Side) => {
    const e = eyeOf(FACE_OF[state], side);
    return { group: eyeTransform(solid?.depth ?? null, side, pose), path: { d: pathOf(e), strokeWidth: e[6] } };
  };
  return {
    all: allTransform(pose),
    slices: solid ? sliceTransforms(pose.rot[0], pose.rot[1], solid) : [],
    l: eye("l"),
    r: eye("r"),
  };
}

// Faces with no open eye to close.
const NO_BLINK = new Set<Expression>(["scared", "neutral", "happy", "sad", "sleepy", "squinted", "confused", "dots", "dot", "wave", "bang", "none"]);

const MORPH_MS = 280;
const BRIDGE_S = 0.35;
const BLINK_MIN = 2800;
const BLINK_SPREAD = 3700;
const BLINK_MS = 260;
const POINTER_HOLD = 2500;
const TYPING_HOLD = 1200;
const PERK_MS = 600;
const NOD_S = 0.5;
// How far the head turns to follow the pointer, and how much the body leans with it.
const GAZE = { pitch: 16, yaw: 24, x: 0.04, y: 0.03 };

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export type MascotRefs = {
  svg: RefObject<SVGSVGElement | null>;
  /** Body and face together: shift, lean and squash. */
  all: RefObject<SVGGElement | null>;
  /** The body: one element for a ball, the stack of slices for a slab. */
  body: RefObject<SVGGElement | null>;
  /** Glyph parts that ride on the face. */
  face: RefObject<SVGGElement | null>;
  lids: RefObject<SVGGElement | null>;
  left: RefObject<SVGPathElement | null>;
  right: RefObject<SVGPathElement | null>;
};

type Engine = { setState: (s: MascotState) => void };

/**
 * Drives one avatar straight on the DOM (no React render): the head pose from
 * clips and the pointer, expression morphs, blink and passing reactions.
 * `mode` picks what the head follows; false keeps the pose and face but drops
 * the listeners. `solid` is the body's shape, or null for the ball.
 */
export function useMascot(
  refs: MascotRefs,
  mode: EyesMode | false,
  state: MascotState,
  solid: SolidShape | null = null,
) {
  const engine = useRef<Engine | null>(null);
  const latest = useRef(state);
  latest.current = state;

  useEffect(() => {
    const root = refs.svg.current;
    const all = refs.all.current;
    const body = refs.body.current;
    const face = refs.face.current;
    const lids = refs.lids.current;
    const eyes = { l: refs.left.current, r: refs.right.current };
    if (!root || !all || !body || !face || !lids || !eyes.l || !eyes.r) return;

    let current = latest.current;
    const depth = solid?.depth ?? null;

    // Face
    let flash: Expression | null = null;
    let flashTimer = 0;
    let shown: Expression = FACE_OF[current];
    let shape = { l: eyeOf(shown, "l"), r: eyeOf(shown, "r") };
    let morph = 0;
    const writeFace = () => {
      for (const side of ["l", "r"] as const) {
        eyes[side]!.setAttribute("d", pathOf(shape[side]));
        eyes[side]!.setAttribute("stroke-width", String(n(shape[side][6])));
      }
    };
    const show = (next: Expression) => {
      if (next === shown) return;
      shown = next;
      cancelAnimationFrame(morph);
      const from = shape;
      const to = { l: eyeOf(next, "l"), r: eyeOf(next, "r") };
      if (reduced()) {
        shape = to;
        writeFace();
        return;
      }
      const t0 = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - t0) / MORPH_MS);
        const p = t * t * (3 - 2 * t);
        const blend = (a: Eye, b: Eye) => a.map((v, i) => v + (b[i] - v) * p) as Eye;
        shape = { l: blend(from.l, to.l), r: blend(from.r, to.r) };
        writeFace();
        if (t < 1) morph = requestAnimationFrame(step);
      };
      morph = requestAnimationFrame(step);
    };
    const refresh = () => show(flash ?? FACE_OF[current]);
    // A passing reaction (hover perk, send cheer) on top of the state's own face.
    const react = (x: Expression, ms: number) => {
      if (reduced() || FACE_OF[current] !== "neutral") return;
      flash = x;
      clearTimeout(flashTimer);
      flashTimer = window.setTimeout(() => {
        flash = null;
        refresh();
      }, ms);
      refresh();
    };

    // Body
    let clip: Clip | null = null;
    let clipT = 0;
    let bridge: { from: Pose; t: number } | null = null;
    let pose = REST;
    let target: { x: number; y: number } | null = null;
    const gaze = { x: 0, y: 0, hold: 0 };
    let nodT = -1;
    let raf = 0;
    let last = 0;
    let rest = 0;

    const render = (p: Pose) => {
      all.setAttribute("transform", allTransform(p));
      if (solid) {
        const slices = sliceTransforms(p.rot[0], p.rot[1], solid);
        for (let i = 0; i < body.children.length; i++) body.children[i].setAttribute("transform", slices[i]);
      }
      for (const side of ["l", "r"] as const) {
        const g = eyes[side]!.parentElement!;
        const e = eyeTransform(depth, side, p);
        g.setAttribute("transform", e.transform);
        g.setAttribute("opacity", String(e.opacity));
      }
      const c = onSolid(depth, 0, FACE_Y, p.rot[0], p.rot[1]);
      face.setAttribute(
        "transform",
        `translate(${n(16 + c.x)} ${n(16 + c.y)}) scale(${n(c.fx)} ${n(c.fy)}) translate(-16 ${n(-16 - FACE_Y)})`,
      );
      face.setAttribute("opacity", String(n(c.alpha)));
    };

    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.1, last ? (now - last) / 1000 : 0);
      last = now;
      let busy = false;

      if (clip) {
        clipT += dt;
        if (clipT >= clip.dur) {
          if (clip.loop) clipT %= clip.dur;
          else if (clip.hold) clipT = clip.dur;
          else {
            // Back to rest; drop whole turns so a spin does not unwind.
            const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;
            const end = sample(clip, clip.dur);
            bridge = { from: { ...end, rot: end.rot.map(wrap) as Pose["rot"] }, t: 0 };
            clip = null;
          }
        }
        if (clip && (clip.loop || clipT < clip.dur)) busy = true;
      }

      let next: Pose;
      if (clip) next = sample(clip, clipT);
      else {
        // At rest the head turns from its resting view toward what it follows.
        const want = target ? 1 : 0;
        const ease = 1 - 0.86 ** (dt * 60);
        if (target) {
          const r = root.getBoundingClientRect();
          // Reach scales with the avatar so small and large ones turn alike.
          const reach = Math.max(r.width, 1) * (mode === "always" ? 4 : 1.2);
          const clamp = (v: number) => Math.max(-1, Math.min(1, v));
          const gx = clamp((target.x - (r.left + r.width / 2)) / reach);
          const gy = clamp((target.y - (r.top + r.height / 2)) / reach);
          gaze.x += (gx - gaze.x) * ease;
          gaze.y += (gy - gaze.y) * ease;
          if (Math.abs(gx - gaze.x) + Math.abs(gy - gaze.y) > 0.004) busy = true;
        }
        gaze.hold += (want - gaze.hold) * ease;
        if (Math.abs(want - gaze.hold) > 0.004) busy = true;
        else gaze.hold = want;
        const looking: Pose = {
          rot: [gaze.y * GAZE.pitch, gaze.x * GAZE.yaw, 0],
          pos: [gaze.x * GAZE.x, -gaze.y * GAZE.y],
          scl: [1, 1],
        };
        next = mix(REST, looking, gaze.hold);
      }

      if (bridge) {
        bridge.t += dt;
        const u = Math.min(1, bridge.t / BRIDGE_S);
        next = mix(bridge.from, next, u * u * (3 - 2 * u));
        if (u >= 1) bridge = null;
        else busy = true;
      }
      pose = next;

      if (nodT >= 0) {
        nodT += dt;
        const u = nodT / NOD_S;
        if (u >= 1) nodT = -1;
        else {
          next = { ...next, rot: [next.rot[0] + 16 * Math.sin(Math.PI * u) ** 2, next.rot[1], next.rot[2]] };
          busy = true;
        }
      }

      render(next);
      if (busy) raf = requestAnimationFrame(frame);
      else last = 0;
    };
    const kick = () => {
      if (reduced()) return;
      raf ||= requestAnimationFrame(frame);
    };
    const play = (next: Clip | null) => {
      if (reduced()) {
        render(next ? sample(next, next.loop ? 0 : next.dur) : REST);
        return;
      }
      bridge = { from: pose, t: 0 };
      clip = next;
      clipT = 0;
      if (!next) gaze.hold = 0;
      kick();
    };
    const look = (p: { x: number; y: number } | null, hold = 0) => {
      target = p;
      clearTimeout(rest);
      if (p && hold) rest = window.setTimeout(() => look(null), hold);
      kick();
    };

    engine.current = {
      setState(next) {
        if (next === current) return;
        current = next;
        root.dataset.state = next;
        flash = null;
        clearTimeout(flashTimer);
        refresh();
        play(CLIPS[next] ?? null);
      },
    };

    // Mount: take the state's pose without replaying a one-shot.
    root.dataset.state = current;
    writeFace();
    const starting = CLIPS[current];
    if (starting && (starting.loop || starting.hold)) {
      clip = starting;
      clipT = starting.loop ? 0 : starting.dur;
    }
    pose = clip ? sample(clip, clipT) : REST;
    render(pose);
    if (clip?.loop) kick();

    const offs: (() => void)[] = [];
    let blink = 0;
    let fidget = 0;
    if (mode) {
      const doBlink = () => {
        if (!document.hidden && !reduced() && !NO_BLINK.has(shown)) {
          lids.animate([{ transform: "scaleY(1)" }, { transform: "scaleY(0.12)", offset: 0.45 }, { transform: "scaleY(1)" }], {
            duration: BLINK_MS,
            easing: "ease-in-out",
          });
        }
        blink = window.setTimeout(doBlink, BLINK_MIN + Math.random() * BLINK_SPREAD);
      };
      blink = window.setTimeout(doBlink, BLINK_MIN + Math.random() * BLINK_SPREAD);

      const on = <K extends keyof GlobalEventHandlersEventMap>(
        el: EventTarget,
        type: K,
        fn: (e: GlobalEventHandlersEventMap[K]) => void,
      ) => {
        el.addEventListener(type, fn as EventListener, { passive: true });
        offs.push(() => el.removeEventListener(type, fn as EventListener));
      };
      if (mode === "always") {
        on(window, "pointermove", (e) => look({ x: e.clientX, y: e.clientY }, POINTER_HOLD));
        on(document, "input", (e) => {
          if (!(e.target instanceof HTMLElement)) return;
          const r = e.target.getBoundingClientRect();
          look({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, TYPING_HOLD);
        });
        const cheer = () => {
          if (FACE_OF[current] !== "neutral" || reduced()) return;
          nodT = 0;
          kick();
          react("happy", PERK_MS);
        };
        window.addEventListener("ownbot:cheer", cheer);
        offs.push(() => window.removeEventListener("ownbot:cheer", cheer));

        // Left alone, a large avatar does something small now and then.
        const doFidget = () => {
          if (current === "idle" && !clip && !target && !document.hidden) {
            play(FIDGETS[Math.floor(Math.random() * FIDGETS.length)]);
          }
          fidget = window.setTimeout(doFidget, 7000 + Math.random() * 8000);
        };
        fidget = window.setTimeout(doFidget, 5000 + Math.random() * 6000);
      } else {
        const scope = (root.closest("button, a, [data-eyes-scope]") as HTMLElement | null) ?? root;
        on(scope, "pointerenter", () => react("surprised", PERK_MS));
        on(scope, "pointermove", (e) => look({ x: e.clientX, y: e.clientY }));
        on(scope, "pointerleave", () => look(null));
      }
    }

    return () => {
      engine.current = null;
      offs.forEach((off) => off());
      cancelAnimationFrame(raf);
      cancelAnimationFrame(morph);
      clearTimeout(rest);
      clearTimeout(blink);
      clearTimeout(fidget);
      clearTimeout(flashTimer);
    };
  }, [refs.svg, refs.all, refs.body, refs.face, refs.lids, refs.left, refs.right, mode, solid]);

  useEffect(() => {
    engine.current?.setState(state);
  }, [state]);
}

// What each Bot is doing, plus whether the app has been left alone long enough to doze.

const REST_MS = 8000;
const WAKE_MS = 1600;
const SLEEP_AFTER_MS = 3 * 60_000;

const store = createStore({
  bots: {} as Record<string, MascotState>,
  asleep: false,
  waking: false,
});

const rests = new Map<string, number>();

/**
 * Set what a Bot is doing. "finished" and "failed" return to idle on their
 * own; pass `restMs` to make any other state do the same.
 */
export function setMascot(botId: string, state: MascotState, restMs?: number) {
  clearTimeout(rests.get(botId));
  rests.delete(botId);
  store.set((s) => ({ bots: { ...s.bots, [botId]: state } }));
  const rest = restMs ?? (state === "finished" || state === "failed" ? REST_MS : 0);
  if (rest) {
    rests.set(
      botId,
      window.setTimeout(() => setMascot(botId, "idle"), rest),
    );
  }
}

export const getMascot = (botId: string): MascotState => store.get().bots[botId] ?? "idle";

/** Hold a state while `on` is true (dictation bar open, voice chat running) and let go after. */
export function useMascotWhile(botId: string, state: MascotState, on: boolean) {
  useEffect(() => {
    if (!on) return;
    setMascot(botId, state);
    return () => {
      if (store.get().bots[botId] === state) setMascot(botId, "idle");
    };
  }, [botId, state, on]);
}

export function useMascotState(botId: string): MascotState {
  return useStore(store, (s) => {
    const own = s.bots[botId] ?? "idle";
    if (own !== "idle") return own;
    return s.asleep ? "sleeping" : s.waking ? "waking" : "idle";
  });
}

/** Idle Bots fall asleep after a while without input and wake on the next one. */
export function initMascotIdle() {
  let last = Date.now();
  let wake = 0;
  const active = () => {
    last = Date.now();
    if (!store.get().asleep) return;
    store.set({ asleep: false, waking: true });
    clearTimeout(wake);
    wake = window.setTimeout(() => store.set({ waking: false }), WAKE_MS);
  };
  for (const type of [
    "pointermove",
    "pointerdown",
    "keydown",
    "wheel",
    "focus",
  ]) {
    window.addEventListener(type, active, { passive: true });
  }
  window.setInterval(() => {
    if (!store.get().asleep && Date.now() - last > SLEEP_AFTER_MS)
      store.set({ asleep: true });
  }, 10_000);
}

// Dev console: __mascot("own", "searching") to look at any state.
if (import.meta.env.DEV) Object.assign(window, { __mascot: setMascot });
