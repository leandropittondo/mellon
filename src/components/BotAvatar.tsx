import type React from "react";
import { useRef } from "react";
import { avatarTone, type Bot } from "../lib/bots";
import {
  firstPaint,
  useMascot,
  useMascotState,
  type EyesMode,
  type MascotState,
} from "../lib/mascot";

// Every avatar has a screen for a face; they differ by silhouette (body) and
// by what grows on top (crown, in leaf color). The screen sits at x 6.6-25.4,
// y 14.6-25, so every body covers that area.
const DROP = (
  <path transform="translate(-2.48 -2.66) scale(.44)" d="M42 14c16 11 28 23 28 37a28 28 0 0 1-56 0c0-14 12-26 28-37z" />
);
const ROUND = <circle cx="16" cy="19.8" r="12.3" />;
// `base`: where the crown meets the body; it sways from there.
const VARIANTS: { body: React.ReactNode; crown?: React.ReactNode; base?: number }[] = [
  // Sprout: the seed pod with a leaf.
  { body: DROP, crown: <path d="M16 4c.3-2.6 2.3-4 5-4-.3 2.6-2.3 4-5 4z" /> },
  // Bloom: a round pod with a small flower.
  {
    body: ROUND,
    base: 7.8,
    crown: (
      <>
        <path d="M16 7.8V5.4" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        {[0, 72, 144, 216, 288].map((a) => (
          <circle key={a} cx={16 + 2.3 * Math.sin((a * Math.PI) / 180)} cy={2.9 - 2.3 * Math.cos((a * Math.PI) / 180)} r="1.75" />
        ))}
        <circle cx="16" cy="2.9" r="1.3" fill="var(--pod-screen)" />
      </>
    ),
  },
  // Antenna: a soft square with an antenna.
  {
    body: <rect x="3.2" y="8.4" width="25.6" height="23.8" rx="9.5" />,
    base: 8.6,
    crown: (
      <>
        <path d="M16 8.6V3.6" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        <circle cx="16" cy="2.6" r="2" />
      </>
    ),
  },
  // Kitty: round with pointed ears.
  {
    body: (
      <>
        {ROUND}
        <path d="M6.2 13.2 5.6 3.6l7.6 5.2z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M25.8 13.2 26.4 3.6l-7.6 5.2z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      </>
    ),
  },
  // Bunny: a tall capsule with long ears.
  {
    body: (
      <>
        <rect x="4.2" y="7.4" width="23.6" height="24.8" rx="11.8" />
        <rect x="8.8" y="-1.6" width="4.8" height="13" rx="2.4" transform="rotate(-10 11.2 10)" />
        <rect x="18.4" y="-1.6" width="4.8" height="13" rx="2.4" transform="rotate(10 20.8 10)" />
      </>
    ),
  },
  // Cloud: a puffy body.
  {
    body: (
      <>
        <circle cx="16" cy="21.4" r="10.8" />
        <circle cx="9.2" cy="15.6" r="6.2" />
        <circle cx="16.4" cy="11.8" r="7.2" />
        <circle cx="23.2" cy="15.6" r="6.2" />
      </>
    ),
  },
];

export const AVATAR_SHAPES = VARIANTS.map((_, i) => i);

export function AvatarShape({
  shape,
  color,
  size,
  eyes = true,
  follow = "hover",
  state = "idle",
}: {
  shape: number;
  color: string;
  size: number;
  eyes?: boolean;
  /** "hover": eyes track the pointer over the avatar's button. "always": anywhere in the window. */
  follow?: EyesMode | false;
  /** What the Bot is doing; picks the face and the body motion. */
  state?: MascotState;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const all = useRef<SVGGElement>(null);
  const body = useRef<SVGGElement>(null);
  const face = useRef<SVGGElement>(null);
  const lids = useRef<SVGGElement>(null);
  const left = useRef<SVGPathElement>(null);
  const right = useRef<SVGPathElement>(null);
  useMascot({ svg, all, body, face, lids, left, right }, eyes ? follow : false, state, null);
  // The engine owns pose and eyes after mount; these are only the first paint.
  const first = useRef(state).current;
  const paint = useRef(firstPaint(first, null)).current;
  // Screen and face colors come from the theme (.pod in index.css).
  const eye = "var(--pod-eye)";
  const screen = "var(--pod-screen)";
  const variant = VARIANTS[((shape % VARIANTS.length) + VARIANTS.length) % VARIANTS.length];
  return (
    <svg
      ref={svg}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden
      data-state={first}
      className="pod shrink-0 overflow-visible"
      style={{ ["--pod" as string]: color }}
    >
      <g ref={all} transform={paint.all}>
        {variant.crown && (
          <g
            className="avatar-leaf"
            fill="var(--avatar-leaf)"
            color="var(--avatar-leaf)"
            style={{ transformOrigin: `16px ${variant.base ?? 4}px` }}
          >
            {variant.crown}
          </g>
        )}
        <g ref={body} fill={color} color={color}>
          {variant.body}
        </g>
        {eyes && (
          <>
            <rect x="6.6" y="14.6" width="18.8" height="10.4" rx="5.2" fill={screen} />
            {/* The face is drawn around (16, 14.9); it sits scaled on the screen. */}
            <g transform="translate(16 19.8) scale(.72) translate(-16 -14.9)">
            <g ref={face}>
              {/* writing: a pencil laying down a line */}
              <g fill="none" stroke={eye} strokeLinecap="round">
                <path className="avatar-ink" d="M10.4 19.2H21.6" strokeWidth="1.5" pathLength="1" />
                <path className="avatar-pencil" d="M10.9 18.2L15.4 11.4" strokeWidth="2.5" />
              </g>
              <g fill="none" stroke={eye}>
                {[0, 1, 2].map((i) => (
                  <circle key={i} className="avatar-ring" cx="16" cy="14.9" r="9" strokeWidth="1.1" style={{ animationDelay: `${(-i * 1.3) / 3}s` }} />
                ))}
              </g>
              <g fill={eye}>
                {[0, 1, 2, 3, 4].map((i) => (
                  <g key={i} className="avatar-orbit" style={{ ["--d" as string]: `${(-i * 3.7) / 5}s` }}>
                    <circle cx="16" cy="14.9" r="1.5" />
                  </g>
                ))}
                <circle className="avatar-wave" cx="10" cy="14.9" r="1.3" />
                <circle className="avatar-wave" cx="22" cy="14.9" r="1.3" style={{ animationDelay: "0.36s" }} />
                {/* sending, receiving: a packet leaving or arriving, with its trail */}
                <circle className="avatar-packet" cx="16" cy="14.9" r="1.7" />
                <circle className="avatar-packet avatar-trail" cx="16" cy="14.9" r="1" />
                {/* uploading: a dot rising into a tray */}
                <rect className="avatar-tray" x="11" y="9.6" width="10" height="1.7" rx="0.85" />
                <circle className="avatar-lift" cx="16" cy="14.9" r="1.6" />
              </g>
            </g>
            <g ref={lids} className="avatar-lids" fill="none" stroke={eye} strokeLinecap="round">
              <g {...paint.l.group}>
                <path ref={left} className="avatar-eye" {...paint.l.path} />
              </g>
              <g {...paint.r.group}>
                <path ref={right} className="avatar-eye" {...paint.r.path} />
              </g>
            </g>
            </g>
          </>
        )}
      </g>
    </svg>
  );
}

export function BotAvatar({
  bot,
  size = 40,
  follow,
}: {
  bot: Bot;
  size?: number;
  follow?: EyesMode | false;
}) {
  const state = useMascotState(bot.id);
  if (bot.shape !== undefined) {
    return (
      <span className="inline-flex shrink-0">
        <AvatarShape shape={bot.shape} color={avatarTone(bot.accent)} size={size} follow={follow} state={state} />
      </span>
    );
  }
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold"
      style={{
        width: size,
        height: size,
        background: bot.accent,
        color: bot.accentText,
        fontSize: size * 0.42,
      }}
    >
      {bot.name[0]}
    </span>
  );
}
