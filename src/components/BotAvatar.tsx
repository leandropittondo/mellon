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

// The body is a seed pod with a screen for a face. Bots differ by color and by
// what grows from the pod's tip.
const CROWNS: React.ReactNode[] = [
  <path key="leaf" d="M16 4c.3-2.6 2.3-4 5-4-.3 2.6-2.3 4-5 4z" />,
  <>
    <path d="M16 4c.3-2.6 2.3-4 5-4-.3 2.6-2.3 4-5 4z" />
    <path d="M16 4c-.3-2.6-2.3-4-5-4 .3 2.6 2.3 4 5 4z" />
  </>,
  <path key="curl" d="M16 4c0-2 1.5-3.4 3.3-2.8 1.4.5 1.1 2.3-.3 2.1" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />,
  <>
    <path d="M16 4V1.9" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    <circle cx="16" cy="1.3" r="1.5" />
  </>,
  <>
    <path d="M16 4c-1.2-1.5-1.2-3.4 0-4.8 1.2 1.4 1.2 3.3 0 4.8z" />
    <path d="M16 4c.6-1.8 1.9-2.6 3.6-2.4-.5 1.6-1.8 2.4-3.6 2.4z" />
    <path d="M16 4c-.6-1.8-1.9-2.6-3.6-2.4.5 1.6 1.8 2.4 3.6 2.4z" />
  </>,
  <path key="big" d="M16 4.2c-.5-3.2-3-4.9-6.4-4.8.4 3.2 2.9 5 6.4 4.8z" />,
];

export const AVATAR_SHAPES = CROWNS.map((_, i) => i);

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
  // The face glows in a light tint of the body on a screen dyed dark with it.
  const eye = `color-mix(in oklab, ${color} 40%, white)`;
  const screen = `color-mix(in oklab, ${color} 22%, #0c0b10)`;
  const crown = CROWNS[((shape % CROWNS.length) + CROWNS.length) % CROWNS.length];
  return (
    <svg
      ref={svg}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden
      data-state={first}
      className="shrink-0 overflow-visible"
    >
      <g ref={all} transform={paint.all}>
        <g className="avatar-leaf" fill="var(--avatar-leaf)" color="var(--avatar-leaf)">
          {crown}
        </g>
        <g ref={body} fill={color}>
          <path
            transform="translate(-2.48 -2.66) scale(.44)"
            d="M42 14c16 11 28 23 28 37a28 28 0 0 1-56 0c0-14 12-26 28-37z"
          />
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
