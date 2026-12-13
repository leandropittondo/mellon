import { AVATAR_COLORS, avatarTone, textOn } from "../lib/bots";
import { AVATAR_SHAPES, AvatarShape } from "./BotAvatar";

// Shape row (scrolls sideways) over a row of color swatches. Used when
// creating a Bot and from the avatar in its settings.
export function AvatarPicker({
  shape,
  color,
  onShape,
  onColor,
}: {
  shape: number;
  color: number;
  onShape: (i: number) => void;
  onColor: (i: number) => void;
}) {
  const fill = AVATAR_COLORS[color] ?? AVATAR_COLORS[0];
  return (
    <div className="flex flex-col gap-3">
      {/* The edges fade so more shapes read as "keep going". */}
      <div
        className="-mx-3 flex snap-x snap-mandatory scroll-px-3 gap-1.5 overflow-x-auto px-3 [mask-image:linear-gradient(to_right,transparent,black_14px,black_calc(100%-14px),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="radiogroup"
        aria-label="Shape"
        onWheel={(e) => {
          // A vertical mouse wheel scrolls the row too.
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY;
        }}
      >
        {AVATAR_SHAPES.map((_, i) => (
          <button
            key={i}
            role="radio"
            aria-checked={i === shape}
            aria-label={`Shape ${i + 1}`}
            onClick={() => onShape(i)}
            ref={(el) => {
              if (el && i === shape) el.scrollIntoView({ block: "nearest", inline: "nearest" });
            }}
            className="flex size-11 shrink-0 snap-start items-center justify-center rounded-full transition-[background-color,transform] duration-[120ms] outline-none hover:bg-hover active:scale-95 aria-checked:bg-active"
            style={{ ["--avatar-eye" as string]: textOn(fill) }}
          >
            <AvatarShape shape={i} color={avatarTone(fill)} size={30} />
          </button>
        ))}
      </div>
      <div className="h-px bg-border-3" />
      <div className="flex justify-between" role="radiogroup" aria-label="Color">
        {AVATAR_COLORS.map((c, i) => (
          <button
            key={c}
            role="radio"
            aria-checked={i === color}
            aria-label={`Color ${i + 1}`}
            onClick={() => onColor(i)}
            className="relative size-[22px] rounded-full transition-transform duration-[120ms] outline-none hover:scale-110 active:scale-95"
            style={{ background: c }}
          >
            {i === color && (
              <span className="absolute -inset-[3px] rounded-full shadow-[0_0_0_1.5px_var(--c-ink)]" />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
