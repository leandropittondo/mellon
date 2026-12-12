import type { App } from "../../lib/apps";
import { textOn } from "../../lib/bots";

// Monogram tile with a 26% squircle radius and inner hairline.
export function AppTile({ app, size = 36 }: { app: App; size?: number }) {
  const letters = app.name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2);
  return (
    <span
      aria-hidden
      className="relative flex shrink-0 items-center justify-center font-semibold after:absolute after:inset-0 after:rounded-[inherit] after:shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.12)]"
      style={{
        width: size,
        height: size,
        borderRadius: "26%",
        background: app.color,
        color: textOn(app.color),
        fontSize: size * (letters.length > 1 ? 0.36 : 0.44),
      }}
    >
      {letters}
    </span>
  );
}
