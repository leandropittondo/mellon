import { useMemo, useState } from "react";
import { Menu } from "@base-ui/react/menu";
import { Tooltip } from "@base-ui/react/tooltip";
import {
  CaretRightIcon,
  CheckIcon,
  FileTextIcon,
  ImageIcon,
  MagnifyingGlassIcon,
  StarIcon,
} from "@phosphor-icons/react";
import type { Bot } from "../lib/bots";

type Kind = "page" | "media" | "file";
type Item = { id: string; title: string; kind: Kind; at: Date };

const DAY = 86_400_000;
const now = Date.now();
// Placeholder library until files are wired to a backend.
const ITEMS: Item[] = [
  {
    id: "1",
    title: "Screenshot 2026-12-12 at 09.57.09.png",
    kind: "media",
    at: new Date(now - 2 * 3_600_000),
  },
  {
    id: "2",
    title: "Weekly founder routine",
    kind: "file",
    at: new Date(now - 5 * 3_600_000),
  },
  { id: "3", title: "Home page", kind: "page", at: new Date(now - 32 * DAY) },
  {
    id: "4",
    title: "Developers page",
    kind: "page",
    at: new Date(now - 34 * DAY),
  },
  {
    id: "5",
    title: "Product teams page",
    kind: "page",
    at: new Date(now - 36 * DAY),
  },
  {
    id: "6",
    title: "Developers page on mobile",
    kind: "page",
    at: new Date(now - 40 * DAY),
  },
];

const FILTERS = [
  { value: "all", label: "All" },
  { value: "page", label: "Pages" },
  { value: "media", label: "Media" },
  { value: "file", label: "Files" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];

const KIND_LABEL: Record<Kind, string> = {
  page: "Page",
  media: "Image",
  file: "File",
};

// Geometry: 36px pill search, 26px filter chips 8px apart (selected
// chip inverts), then groups titled like Activity sections, each a white card
// with 4px padding and 36px rows that reveal the age and a star on hover.
export function Library({ bot }: { bot: Bot }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [order, setOrder] = useState<"desc" | "asc">("desc");
  const [grouped, setGrouped] = useState(true);
  const [starred, setStarred] = useState<Set<string>>(new Set());

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const items = ITEMS.filter(
      (i) =>
        (filter === "all" || i.kind === filter) &&
        i.title.toLowerCase().includes(q),
    ).sort((a, b) =>
      order === "desc"
        ? b.at.getTime() - a.at.getTime()
        : a.at.getTime() - b.at.getTime(),
    );
    if (!grouped) return items.length ? [{ title: "", items }] : [];
    const today = items.filter((i) => now - i.at.getTime() < DAY);
    const older = items.filter((i) => now - i.at.getTime() >= DAY);
    return [
      { title: "Today", items: today },
      { title: "Older", items: older },
    ].filter((g) => g.items.length);
  }, [query, filter, order, grouped]);

  return (
    <div className="flex flex-col">
      <label className="flex h-9 items-center gap-2 rounded-full bg-elevated px-3 shadow-[0_0_0_0.5px_var(--c-border-2)] transition-shadow focus-within:shadow-[0_0_0_0.5px_var(--c-border-1)]">
        <MagnifyingGlassIcon size={16} className="text-ink-secondary" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search"
          className="min-w-0 flex-1 bg-transparent text-x14 outline-none placeholder:text-ink-tertiary"
        />
      </label>

      <div className="mt-6 flex items-center gap-2 pl-1.5">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => setFilter(f.value)}
            data-selected={filter === f.value || undefined}
            className="h-[26px] rounded-full bg-hover px-2.5 text-x14 text-ink transition-colors duration-[120ms] hover:bg-secondary-hover data-[selected]:bg-ink data-[selected]:text-on-ink data-[selected]:hover:bg-ink-hover"
          >
            {f.label}
          </button>
        ))}
        <SortMenu
          order={order}
          onOrder={setOrder}
          grouped={grouped}
          onGrouped={setGrouped}
        />
      </div>

      <Tooltip.Provider delay={400} closeDelay={0}>
        <div className="mt-6 flex flex-col gap-[26px]">
          {groups.map((g) => (
            <section key={g.title || "all"} className="flex flex-col gap-2.5">
              {g.title && (
                <h3 className="flex h-4 items-center px-2.5 text-x14 text-ink-secondary">
                  {g.title}
                </h3>
              )}
              <div className="flex flex-col rounded-xl bg-elevated p-1 shadow-[0_0_0_0.5px_var(--c-border-3)]">
                {g.items.map((item) => (
                  <Row
                    key={item.id}
                    item={item}
                    bot={bot}
                    starred={starred.has(item.id)}
                    onStar={() =>
                      setStarred((s) => {
                        const next = new Set(s);
                        if (next.has(item.id)) next.delete(item.id);
                        else next.add(item.id);
                        return next;
                      })
                    }
                  />
                ))}
              </div>
            </section>
          ))}
          {groups.length === 0 && (
            <p className="pt-2 text-center text-x14 text-ink-tertiary">
              No matches.
            </p>
          )}
        </div>
      </Tooltip.Provider>
    </div>
  );
}

function Row({
  item,
  bot,
  starred,
  onStar,
}: {
  item: Item;
  bot: Bot;
  starred: boolean;
  onStar: () => void;
}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        render={<div role="button" tabIndex={0} />}
        className="group flex h-9 items-center gap-2.5 rounded-lg px-2 transition-colors duration-[120ms] hover:bg-hover"
      >
        <KindIcon kind={item.kind} />
        <span className="min-w-0 flex-1 truncate text-x14">{item.title}</span>
        <span className="hidden items-center gap-2 group-hover:flex">
          <span className="text-x14 text-ink-tertiary">
            {relativeAge(item.at)}
          </span>
        </span>
        <button
          aria-label={starred ? "Unstar" : "Star"}
          onClick={(e) => {
            e.stopPropagation();
            onStar();
          }}
          className={`-mr-1 size-6 items-center justify-center rounded-md text-ink-secondary hover:text-ink ${starred ? "flex" : "hidden group-hover:flex"}`}
        >
          <StarIcon size={16} weight={starred ? "fill" : "regular"} />
        </button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Positioner side="top" sideOffset={6} align="center">
          <Tooltip.Popup className="popover w-[248px] overflow-hidden rounded-[14px] bg-elevated shadow-[var(--shadow-popover)]">
            <div className="h-24 bg-[linear-gradient(135deg,#f3eee6,#e9e2d6)]" />
            <div className="flex flex-col gap-1 px-3 pt-2.5 pb-3">
              <span className="text-x13 text-ink-tertiary">
                {KIND_LABEL[item.kind]}
              </span>
              <span className="truncate text-x14 font-medium">
                {item.title}
              </span>
              <span className="mt-1 flex items-center gap-1.5 text-x13 text-ink-secondary">
                <span
                  className="size-3.5 rounded-full"
                  style={{ background: bot.accent }}
                />
                {bot.name} ·{" "}
                {item.at.toLocaleString(undefined, {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </span>
            </div>
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

function SortMenu({
  order,
  onOrder,
  grouped,
  onGrouped,
}: {
  order: "desc" | "asc";
  onOrder: (o: "desc" | "asc") => void;
  grouped: boolean;
  onGrouped: (g: boolean) => void;
}) {
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label="Sort and filter"
        className="ml-auto flex size-7 items-center outline-none justify-center rounded-md text-ink-secondary transition-colors hover:bg-hover hover:text-ink data-[popup-open]:bg-hover"
      >
        <SortGlyph />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="bottom" align="end" sideOffset={4}>
          <Menu.Popup className="popover flex min-w-[180px] flex-col rounded-[16px] bg-elevated p-1.5 text-x14 leading-[20px] shadow-[var(--shadow-popover)] outline-none">
            <Submenu label="Sort by" value="Date">
              <Option checked label="Date" />
              <Option label="Name" disabled />
            </Submenu>
            <Submenu
              label="Order"
              value={order === "desc" ? "Descending" : "Ascending"}
            >
              <Option
                checked={order === "desc"}
                label="Descending"
                onClick={() => onOrder("desc")}
              />
              <Option
                checked={order === "asc"}
                label="Ascending"
                onClick={() => onOrder("asc")}
              />
            </Submenu>
            <Submenu label="Group by" value={grouped ? "Time" : "None"}>
              <Option
                checked={grouped}
                label="Time"
                onClick={() => onGrouped(true)}
              />
              <Option
                checked={!grouped}
                label="None"
                onClick={() => onGrouped(false)}
              />
            </Submenu>
            <Submenu label="Filter">
              <Option checked label="Everything" />
              <Option label="Starred" disabled />
            </Submenu>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function Submenu({
  label,
  value,
  children,
}: {
  label: string;
  value?: string;
  children: React.ReactNode;
}) {
  return (
    <Menu.SubmenuRoot>
      <Menu.SubmenuTrigger className="flex h-8 items-center gap-1.5 rounded-[10px] px-2.5 text-ink outline-none data-[highlighted]:bg-hover data-[popup-open]:bg-hover">
        <span className="flex-1">{label}</span>
        {value && <span className="text-ink-tertiary">{value}</span>}
        <CaretRightIcon size={12} weight="bold" className="text-ink-tertiary" />
      </Menu.SubmenuTrigger>
      <Menu.Portal>
        <Menu.Positioner
          side="right"
          align="start"
          sideOffset={4}
          alignOffset={-6}
        >
          <Menu.Popup className="popover flex min-w-[150px] flex-col rounded-[16px] bg-elevated p-1.5 text-x14 leading-[20px] shadow-[var(--shadow-popover)] outline-none">
            {children}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.SubmenuRoot>
  );
}

function Option({
  label,
  checked,
  disabled,
  onClick,
}: {
  label: string;
  checked?: boolean;
  disabled?: boolean;
  onClick?: () => void;
}) {
  return (
    <Menu.Item
      disabled={disabled}
      onClick={onClick}
      className="flex h-8 items-center gap-1.5 rounded-[10px] px-2.5 text-ink outline-none data-[disabled]:text-ink-tertiary data-[highlighted]:bg-hover"
    >
      <span className="flex-1">{label}</span>
      {checked && <CheckIcon size={14} weight="bold" />}
    </Menu.Item>
  );
}

function KindIcon({ kind }: { kind: Kind }) {
  const Icon = kind === "media" ? ImageIcon : FileTextIcon;
  return (
    <span className="flex size-5 shrink-0 items-center justify-center rounded-[5px] bg-hover text-ink-tertiary shadow-[inset_0_0_0_0.5px_var(--c-border-3)]">
      <Icon size={12} />
    </span>
  );
}

// Three lines narrowing downward: the sort/filter control.
function SortGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      aria-hidden
    >
      <path d="M2.5 4.5h11M4.5 8h7M6.5 11.5h3" />
    </svg>
  );
}

function relativeAge(at: Date) {
  const s = (now - at.getTime()) / 1000;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m`;
  if (s < 86_400) return `${Math.round(s / 3600)}h`;
  if (s < 30 * 86_400) return `${Math.round(s / 86_400)}d`;
  if (s < 365 * 86_400) return `${Math.floor(s / (30 * 86_400))}mo`;
  return `${Math.floor(s / (365 * 86_400))}y`;
}
