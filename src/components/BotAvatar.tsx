import { useRef } from "react";
import { avatarTone, type Bot } from "../lib/bots";
import { SOLID_COUNT, solidOf } from "../lib/mascotSolids";
import {
  firstPaint,
  useMascot,
  useMascotState,
  type EyesMode,
  type MascotState,
} from "../lib/mascot";

// Bodies are solids from mascotSolids.ts; index 0 is the ball.
export const AVATAR_SHAPES = Array.from({ length: SOLID_COUNT }, (_, i) => i);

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
  const solid = solidOf(shape);
  const svg = useRef<SVGSVGElement>(null);
  const all = useRef<SVGGElement>(null);
  const body = useRef<SVGGElement>(null);
  const face = useRef<SVGGElement>(null);
  const lids = useRef<SVGGElement>(null);
  const left = useRef<SVGPathElement>(null);
  const right = useRef<SVGPathElement>(null);
  useMascot({ svg, all, body, face, lids, left, right }, eyes ? follow : false, state, solid);
  // The engine owns pose and eyes after mount; these are only the first paint.
  const first = useRef(state).current;
  const paint = useRef(firstPaint(first, solid)).current;
  const eye = "var(--avatar-eye, #fff)";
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
        <g ref={body} fill={color}>
          {solid ? (
            solid.slices.map((d, i) => <path key={i} d={d} transform={paint.slices[i]} />)
          ) : (
            <circle cx="16" cy="16" r="14" />
          )}
        </g>
        {eyes && (
          <>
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
      <span
        className="inline-flex shrink-0"
        style={{ ["--avatar-eye" as string]: bot.accentText }}
      >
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
