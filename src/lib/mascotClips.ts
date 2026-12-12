// Motion clips for the avatar body. A pose is a head turn (pitch, yaw, roll in
// degrees: positive looks down, right, and leans clockwise), a shift (fractions
// of the avatar's size, y up) and a squash. Tracks are keyframes eased per
// segment.

export type Pose = {
  rot: [number, number, number];
  pos: [number, number];
  scl: [number, number];
};

type Bezier = [number, number, number, number];
type Key = { t: number; v: number[]; e?: Bezier };
export type Clip = {
  dur: number;
  /** Repeat until the state changes. */
  loop?: boolean;
  /** Stay on the last frame until the state changes. */
  hold?: boolean;
  rot?: Key[];
  pos?: Key[];
  scl?: Key[];
};

/** Where an idle avatar sits: a three-quarter view, looking up and to the right. */
export const REST: Pose = { rot: [-12, 18, 9], pos: [0, 0], scl: [1, 1] };
const FRONT: Pose = { rot: [0, 0, 0], pos: [0, 0], scl: [1, 1] };

const IN_OUT: Bezier = [0.42, 0, 0.58, 1];
const SNAP: Bezier = [0.6, 0, 0.2, 1];
const k = (t: number, v: number[], e?: Bezier): Key => ({ t, v, e });

function bezier(x: number, [x1, y1, x2, y2]: Bezier) {
  // Solve the curve's x for t, then read y.
  let t = x;
  for (let i = 0; i < 6; i++) {
    const u = 1 - t;
    const cx = 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t - x;
    const dx = 3 * u * u * x1 + 6 * u * t * (x2 - x1) + 3 * t * t * (1 - x2);
    if (Math.abs(dx) < 1e-6) break;
    t = Math.max(0, Math.min(1, t - cx / dx));
  }
  const u = 1 - t;
  return 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t;
}

function track(keys: Key[] | undefined, t: number, fallback: number[]) {
  if (!keys?.length) return fallback;
  if (t <= keys[0].t) return keys[0].v;
  const last = keys[keys.length - 1];
  if (t >= last.t) return last.v;
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1].t <= t) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const p = bezier((t - a.t) / Math.max(b.t - a.t, 1e-9), a.e ?? IN_OUT);
  return a.v.map((v, j) => v + (b.v[j] - v) * p);
}

export function sample(clip: Clip, t: number): Pose {
  return {
    rot: track(clip.rot, t, FRONT.rot) as Pose["rot"],
    pos: track(clip.pos, t, FRONT.pos) as Pose["pos"],
    scl: track(clip.scl, t, FRONT.scl) as Pose["scl"],
  };
}

export const mix = (a: Pose, b: Pose, p: number): Pose => ({
  rot: a.rot.map((v, i) => v + (b.rot[i] - v) * p) as Pose["rot"],
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * p) as Pose["pos"],
  scl: a.scl.map((v, i) => v + (b.scl[i] - v) * p) as Pose["scl"],
});

export const CLIPS: Record<string, Clip> = {
  // listening: leaning in, rocking slowly
  listening: {
    dur: 3.2,
    loop: true,
    rot: [k(0, [6, 0, -4]), k(1.6, [6, 0, 4]), k(3.2, [6, 0, -4])],
    scl: [k(0, [1, 1]), k(1.6, [1.02, 0.985]), k(3.2, [1, 1])],
  },
  // thinking: looking up, head drifting side to side
  thinking: {
    dur: 3.2,
    loop: true,
    rot: [k(0, [-10, -14, -3]), k(1.6, [-12, 14, 3]), k(3.2, [-10, -14, -3])],
  },
  // streaming: bobbing while it talks
  streaming: {
    dur: 1.4,
    loop: true,
    rot: [k(0, [6, -10, -3]), k(0.7, [6, 10, 3]), k(1.4, [6, -10, -3])],
    pos: [
      k(0, [0, 0]),
      k(0.35, [0, 0.035]),
      k(0.7, [0, 0]),
      k(1.05, [0, 0.035]),
      k(1.4, [0, 0]),
    ],
    scl: [
      k(0, [1.025, 0.975]),
      k(0.35, [0.985, 1.02]),
      k(0.7, [1.025, 0.975]),
      k(1.05, [0.985, 1.02]),
      k(1.4, [1.025, 0.975]),
    ],
  },
  // searching: sweeping left and right
  searching: {
    dur: 2.6,
    loop: true,
    rot: [k(0, [4, -26, 0]), k(1.3, [4, 26, 0]), k(2.6, [4, -26, 0])],
  },
  // waiting: floating
  waiting: {
    dur: 3,
    loop: true,
    rot: [k(0, [0, 0, -3]), k(1.5, [0, 0, 3]), k(3, [0, 0, -3])],
    pos: [k(0, [0, -0.02]), k(1.5, [0, 0.04]), k(3, [0, -0.02])],
  },
  // dictating: facing forward so the level meter reads straight
  dictating: { dur: 0.01, hold: true, rot: [k(0, [0, 0, 0])] },
  // sending: faces forward, dipping as each packet leaves
  sending: {
    dur: 1.1,
    loop: true,
    rot: [k(0, [0, 0, 0])],
    scl: [k(0, [1, 1]), k(0.14, [1.06, 0.93]), k(0.32, [0.97, 1.04]), k(0.55, [1, 1]), k(1.1, [1, 1])],
  },
  // receiving: faces forward, swelling as each packet lands
  receiving: {
    dur: 1.2,
    loop: true,
    rot: [k(0, [0, 0, 0])],
    scl: [k(0, [1, 1]), k(0.66, [1, 1]), k(0.8, [1.07, 1.07]), k(1.05, [1, 1]), k(1.2, [1, 1])],
  },
  // uploading and writing: facing forward so the figure reads straight
  uploading: { dur: 0.01, hold: true, rot: [k(0, [0, 0, 0])] },
  writing: { dur: 0.01, hold: true, rot: [k(0, [4, 0, 0])] },
  // alerting: a sharp shake every couple of seconds
  alerting: {
    dur: 2.2,
    loop: true,
    rot: [
      k(0, [0, 0, 0]),
      k(0.07, [0, 0, 8]),
      k(0.15, [0, 0, -7]),
      k(0.23, [0, 0, 5]),
      k(0.31, [0, 0, -3]),
      k(0.42, [0, 0, 0]),
      k(2.2, [0, 0, 0]),
    ],
    pos: [k(0, [0, 0]), k(0.1, [0, 0.05]), k(0.3, [0, 0]), k(2.2, [0, 0])],
  },
  // blocked: shakes its head, then waits with the head cocked
  blocked: {
    dur: 1.3,
    hold: true,
    rot: [
      k(0, [0, 0, 0]),
      k(0.2, [0, 20, 0]),
      k(0.45, [0, -18, 0]),
      k(0.7, [0, 13, 0]),
      k(0.95, [0, -8, 0]),
      k(1.3, [4, 6, -9]),
    ],
  },
  // finished: a hop and a full turn
  finished: {
    dur: 1.5,
    rot: [
      k(0, [0, 0, 0]),
      k(0.3, [0, 0, 0], SNAP),
      k(1.2, [0, 360, 0]),
      k(1.5, [0, 360, 0]),
    ],
    pos: [
      k(0, [0, 0]),
      k(0.12, [0, -0.03]),
      k(0.38, [0, 0.2]),
      k(0.62, [0, 0]),
      k(0.74, [0, 0.03]),
      k(0.86, [0, 0]),
    ],
    scl: [
      k(0, [1, 1]),
      k(0.12, [1.08, 0.9]),
      k(0.38, [0.95, 1.07]),
      k(0.62, [1.07, 0.92]),
      k(0.86, [1, 1]),
    ],
  },
  // failed: a small shake, then the head drops
  failed: {
    dur: 0.9,
    hold: true,
    rot: [
      k(0, [0, 0, 0]),
      k(0.15, [0, -11, 0]),
      k(0.3, [0, 9, 0]),
      k(0.45, [0, -6, 0]),
      k(0.9, [22, 0, -5]),
    ],
    pos: [k(0, [0, 0]), k(0.45, [0, 0]), k(0.9, [0, -0.05])],
    scl: [k(0, [1, 1]), k(0.45, [1, 1]), k(0.9, [1.04, 0.95])],
  },
  // sleeping: slumped, breathing slowly
  sleeping: {
    dur: 3.6,
    loop: true,
    rot: [k(0, [16, 0, 7])],
    pos: [k(0, [0, -0.04])],
    scl: [k(0, [1, 1]), k(1.8, [1.04, 0.96]), k(3.6, [1, 1])],
  },
  // scared: leaning back and trembling, as when carried toward the bin
  scared: {
    dur: 0.24,
    loop: true,
    rot: [k(0, [-14, 0, -4]), k(0.06, [-14, 0, 4]), k(0.12, [-14, 0, -4]), k(0.18, [-14, 0, 4]), k(0.24, [-14, 0, -4])],
    pos: [k(0, [0, 0.02]), k(0.12, [0, 0.035]), k(0.24, [0, 0.02])],
    scl: [k(0, [0.97, 1.05]), k(0.24, [0.97, 1.05])],
  },
  // waking: startled hop
  waking: {
    dur: 0.5,
    pos: [k(0, [0, 0]), k(0.18, [0, 0.13]), k(0.5, [0, 0])],
    scl: [
      k(0, [1, 1]),
      k(0.1, [1.06, 0.93]),
      k(0.22, [0.94, 1.08]),
      k(0.5, [1, 1]),
    ],
  },
};

/** Small things an idle avatar does now and then. */
export const FIDGETS: Clip[] = [
  // looks one way, then the other
  {
    dur: 2.4,
    rot: [
      k(0, [0, 0, 0]),
      k(0.4, [0, -24, 0]),
      k(1, [0, -24, 0]),
      k(1.45, [2, 22, 0]),
      k(2, [2, 22, 0]),
      k(2.4, [0, 0, 0]),
    ],
  },
  // cocks its head
  {
    dur: 1.9,
    rot: [
      k(0, [0, 0, 0]),
      k(0.45, [-4, 8, -12]),
      k(1.3, [-4, 8, -12]),
      k(1.9, [0, 0, 0]),
    ],
  },
  // settles, like a breath
  {
    dur: 1.6,
    rot: [k(0, [0, 0, 0]), k(0.8, [8, 0, 0]), k(1.6, [0, 0, 0])],
    scl: [
      k(0, [1, 1]),
      k(0.5, [1.05, 0.95]),
      k(1.1, [0.98, 1.03]),
      k(1.6, [1, 1]),
    ],
  },
  // a slow full turn
  {
    dur: 1.4,
    rot: [k(0, [0, 0, 0], SNAP), k(1.2, [0, 360, 0]), k(1.4, [0, 360, 0])],
  },
];
