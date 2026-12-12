// The avatar bodies, modeled one by one as soft solids. Each is described by
// its front outline in polar form (distance from the center at every angle),
// rounded off, then inflated: toward the front and back the outline shrinks
// along a pillow profile and loses its corners, so the solid has no flat face
// or hard edge. A solid is stored as outlines at a stack of depths; drawn with
// one flat color and the same rotation, the stack reads as its silhouette.
// Angles run clockwise from the right (y points down, as on screen).

type Radius = (angle: number) => number;

const TAU = Math.PI * 2;
const SAMPLES = 96;
/** Largest reach of any solid from the center, on the 32 grid. */
const REACH = 13.2;

/** A rounded box: `power` 2 is an ellipse, higher is squarer. */
const superellipse =
  (a: number, b: number, power: number): Radius =>
  (t) =>
    (Math.abs(Math.cos(t) / a) ** power + Math.abs(Math.sin(t) / b) ** power) **
    (-1 / power);

/** A regular polygon with one corner pointing at `toward`. */
const polygon = (sides: number, toward: number): Radius => {
  const step = TAU / sides;
  return (t) => {
    const local = ((((t - toward) % step) + step) % step) - step / 2;
    return Math.cos(step / 2) / Math.cos(local);
  };
};

/** Lobes around a core: `lobes` bumps of `height`, the first pointing at `toward`. */
const lobed =
  (
    core: number,
    height: number,
    lobes: number,
    toward: number,
    sharp = 1,
  ): Radius =>
  (t) =>
    core + height * (0.5 + 0.5 * Math.cos(lobes * (t - toward))) ** sharp;

const UP = -Math.PI / 2;
const DOWN = Math.PI / 2;

type Model = {
  name: string;
  radius: Radius;
  /** How many samples each side the corners are averaged over. */
  soften: number;
  /** Half thickness as a share of the mean radius. */
  puff: number;
  /** Slight unevenness so the solid does not read as machined. */
  wobble?: [amount: number, phase: number];
  /** Moves the solid inside its box, for shapes whose center of mass sits low or high. */
  shift?: [x: number, y: number];
};

// Index 0 is the ball, which the avatar draws as a plain sphere.
const MODELS: Model[] = [
  { name: "ball", radius: () => 1, soften: 0, puff: 1 },
  {
    name: "tablet",
    radius: superellipse(10.6, 13.2, 3.6),
    soften: 2,
    puff: 0.6,
    wobble: [0.02, 0.6],
  },
  {
    name: "diamond",
    radius: polygon(4, 0),
    soften: 4,
    puff: 0.58,
    wobble: [0.018, 2.1],
  },
  {
    name: "sparkle",
    radius: lobed(7.4, 6.6, 4, Math.PI / 4, 1.8),
    soften: 3,
    puff: 0.5,
  },
  {
    name: "pebble",
    radius: superellipse(13.6, 12, 3),
    soften: 2,
    puff: 0.66,
    wobble: [0.035, 1.2],
  },
  {
    name: "hex",
    radius: polygon(6, UP),
    soften: 3,
    puff: 0.6,
    wobble: [0.012, 0.3],
  },
  {
    name: "wedge",
    radius: polygon(3, UP),
    soften: 6,
    puff: 0.6,
    shift: [0, 1.6],
  },
  { name: "clover", radius: lobed(6.8, 6.8, 4, 0, 0.7), soften: 3, puff: 0.58 },
  {
    name: "flower",
    radius: lobed(9.2, 4.6, 6, UP, 0.9),
    soften: 2,
    puff: 0.56,
  },
  {
    name: "dome",
    // Round on top, nearly flat underneath.
    radius: (t) =>
      Math.sin(t) < 0
        ? superellipse(12.6, 13.4, 2.2)(t)
        : superellipse(12.6, 10.6, 5)(t),
    soften: 3,
    puff: 0.62,
    shift: [0, 1],
  },
  {
    name: "cloud",
    radius: lobed(8.2, 5.2, 3, DOWN, 0.75),
    soften: 3,
    puff: 0.68,
    wobble: [0.02, 0.9],
  },
  {
    name: "gem",
    radius: polygon(5, UP),
    soften: 4,
    puff: 0.6,
    wobble: [0.015, 1.7],
  },
];

export const SOLID_COUNT = MODELS.length;

export const SLICES = 13;
// Depths from back to front, closer together near the faces where the surface curves most.
const SLICE_AT = Array.from(
  { length: SLICES },
  (_, i) => Math.sin((Math.PI / 2) * ((2 * i) / (SLICES - 1) - 1)) * 0.985,
);
const PILLOW = 2.4;

export type SolidShape = {
  /** Half thickness on the 32 grid. */
  depth: number;
  /** Depth of each slice, back to front, as a share of `depth`. */
  at: number[];
  /** Outline of each slice as a path around the origin. */
  slices: string[];
};

function build(model: Model): SolidShape {
  const raw = Array.from({ length: SAMPLES }, (_, i) => {
    const t = (i / SAMPLES) * TAU;
    const [amount, phase] = model.wobble ?? [0, 0];
    return (
      model.radius(t) *
      (1 +
        amount * Math.sin(2 * t + phase) +
        amount * 0.6 * Math.sin(3 * t + phase * 2))
    );
  });
  // Round the corners by averaging each sample with its neighbours, twice for a smooth falloff.
  const soften = (r: number[]) =>
    r.map((_, i) => {
      let sum = 0;
      for (let d = -model.soften; d <= model.soften; d++)
        sum += r[(i + d + SAMPLES) % SAMPLES];
      return sum / (model.soften * 2 + 1);
    });
  const soft = soften(soften(raw));
  const scale = REACH / Math.max(...soft);
  const outline = soft.map((r) => r * scale);
  const mean = outline.reduce((a, b) => a + b, 0) / SAMPLES;
  const [sx, sy] = model.shift ?? [0, 0];

  const slices = SLICE_AT.map((t) => {
    const u = Math.abs(t);
    const size = (1 - u ** PILLOW) ** (1 / PILLOW);
    const round = 0.4 * u ** 2.5;
    return (
      outline
        .map((r, i) => {
          const angle = (i / SAMPLES) * TAU;
          const reach = (r * (1 - round) + mean * round) * size;
          const x = sx + Math.cos(angle) * reach;
          const y = sy + Math.sin(angle) * reach;
          return `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`;
        })
        .join("") + "Z"
    );
  });
  return { depth: mean * model.puff, at: SLICE_AT, slices };
}

const built = new Map<number, SolidShape>();

/** The solid for an avatar shape, or null for the ball. */
export function solidOf(index: number): SolidShape | null {
  const i = ((index % MODELS.length) + MODELS.length) % MODELS.length;
  if (i === 0) return null;
  let shape = built.get(i);
  if (!shape) built.set(i, (shape = build(MODELS[i])));
  return shape;
}
