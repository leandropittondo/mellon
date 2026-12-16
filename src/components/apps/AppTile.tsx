import { textOn } from "../../lib/bots";

// Each company's own logo, by app id. Where they come from: assets/apps/README.md.
const LOGOS = import.meta.glob<string>("../../assets/apps/*.svg", { eager: true, query: "?url", import: "default" });

// Logo on white, in dark mode too since some are black; initials for an app
// without one. A 26% squircle radius and inner hairline.
export function AppTile({ app, size = 36 }: { app: { id?: string; name: string; color: string }; size?: number }) {
  const logo = app.id && LOGOS[`../../assets/apps/${app.id}.svg`];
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
        background: logo ? "#fff" : app.color,
        color: textOn(app.color),
        fontSize: size * (letters.length > 1 ? 0.36 : 0.44),
      }}
    >
      {logo ? <img src={logo} alt="" draggable={false} className="size-[62%] object-contain" /> : letters}
    </span>
  );
}
