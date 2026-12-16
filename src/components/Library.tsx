import { useState } from "react";
import { Menu } from "@base-ui/react/menu";
import {
  BrowserIcon,
  CaretRightIcon,
  CheckIcon,
  DotsThreeIcon,
  FileTextIcon,
  ImageIcon,
  MagnifyingGlassIcon,
  StarIcon,
} from "@phosphor-icons/react";
import type { Attachment, Bot } from "../lib/bots";
import { chats } from "../lib/chats";
import { useCollection } from "../lib/db";
import { isImage } from "../lib/images";
import { download, isPage, library, type LibraryItem, removeFromLibrary } from "../lib/library";
import { goTo } from "../lib/view";
import { toast } from "./ui/Toast";

const DAY = 86_400_000;

const FILTERS = [
  { value: "all", label: "All" },
  { value: "page", label: "Pages" },
  { value: "file", label: "Files" },
  { value: "starred", label: "Starred" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];

// Files this Bot made. Geometry: 36px pill search, 26px filter chips 8px apart
// (selected chip inverts), then groups titled like Activity sections, each a
// white card with 4px padding and 36px rows that reveal the age, a star and a
// menu on hover.
export function Library({ bot, onOpen }: { bot: Bot; onOpen: (a: Attachment) => void }) {
  const mine = useCollection(library).filter((i) => i.botId === bot.id);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [order, setOrder] = useState<"desc" | "asc">("desc");
  const [by, setBy] = useState<"date" | "name">("date");
  const [grouped, setGrouped] = useState(true);

  const q = query.trim().toLowerCase();
  const items = mine
    .filter(
      (i) =>
        (filter === "all" || (filter === "starred" ? i.starred : isPage(i) === (filter === "page"))) &&
        i.name.toLowerCase().includes(q),
    )
    .sort((a, b) => (by === "name" ? b.name.localeCompare(a.name) : b.createdAt - a.createdAt));
  if (order === "asc") items.reverse();
  const recent = (i: LibraryItem) => Date.now() - i.createdAt < DAY;
  const groups = (
    grouped && by === "date"
      ? [
          { title: "Last 24 hours", items: items.filter(recent) },
          { title: "Older", items: items.filter((i) => !recent(i)) },
        ]
      : [{ title: "", items }]
  ).filter((g) => g.items.length);

  if (!mine.length)
    return (
      <p className="m-0 px-2.5 text-center text-x14 leading-[20px] text-ink-tertiary">
        Documents, pages and charts {bot.name} makes for you are kept here. Ask for one in a chat.
      </p>
    );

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

      <div className="mt-6 flex items-center gap-1.5">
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
          by={by}
          onBy={setBy}
        />
      </div>

      <div className="mt-6 flex flex-col gap-[26px]">
        {groups.map((g) => (
          <section key={g.title || "all"} className="flex flex-col gap-2.5">
            {g.title && (
              <h3 className="m-0 flex h-4 items-center px-2.5 text-x14 font-normal text-ink-secondary">
                {g.title}
              </h3>
            )}
            <div className="flex flex-col rounded-xl bg-elevated p-1 shadow-[0_0_0_0.5px_var(--c-border-3)]">
              {g.items.map((item) => (
                <Row key={item.id} item={item} onOpen={() => onOpen(item)} />
              ))}
            </div>
          </section>
        ))}
        {groups.length === 0 && (
          <p className="m-0 pt-2 text-center text-x14 text-ink-tertiary">No matches</p>
        )}
      </div>
    </div>
  );
}

const HOVER = "items-center justify-center rounded-md text-ink-secondary outline-none hover:text-ink focus-visible:flex";

function Row({ item, onOpen }: { item: LibraryItem; onOpen: () => void }) {
  const Icon = isPage(item) ? BrowserIcon : isImage(item) ? ImageIcon : FileTextIcon;
  return (
    <div className="group flex h-9 items-center gap-1 rounded-lg pr-1 pl-2 transition-colors duration-[120ms] hover:bg-hover has-[[data-popup-open]]:bg-hover">
      <button onClick={onOpen} title={`${item.name}\n${new Date(item.createdAt).toLocaleString()}`} className="flex h-full min-w-0 flex-1 items-center gap-2.5 text-left outline-none">
        <span className="flex size-5 shrink-0 items-center justify-center rounded-[5px] bg-hover text-ink-tertiary shadow-[inset_0_0_0_0.5px_var(--c-border-3)]">
          <Icon size={12} />
        </span>
        <span className="min-w-0 flex-1 truncate text-x14">{item.name}</span>
        <span className="hidden text-x14 text-ink-tertiary group-hover:block">{relativeAge(item.createdAt)}</span>
      </button>
      <button
        aria-label={item.starred ? "Unstar" : "Star"}
        onClick={() => library.update(item.id, { starred: !item.starred })}
        className={`size-6 ${HOVER} ${item.starred ? "flex" : "hidden group-hover:flex"}`}
      >
        <StarIcon size={16} weight={item.starred ? "fill" : "regular"} />
      </button>
      <Menu.Root>
        <Menu.Trigger aria-label={`Options of ${item.name}`} className={`hidden size-6 group-hover:flex data-[popup-open]:flex ${HOVER}`}>
          <DotsThreeIcon size={16} weight="bold" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner side="bottom" align="end" sideOffset={4} className="z-40">
            <Menu.Popup className="popover flex min-w-[190px] flex-col rounded-[16px] bg-elevated p-1.5 text-x14 leading-[20px] shadow-[var(--shadow-popover)] outline-none">
              <Option label="Save in Downloads" onClick={() => download(item)} />
              {chats.get(item.chatId) && (
                <Option
                  label="Show in its chat"
                  onClick={() => goTo(item.chatId, chats.get(item.chatId)?.messages.find((m) => m.attachments?.some((a) => a.id === item.id))?.id)}
                />
              )}
              <Option
                label="Delete"
                danger
                onClick={() => {
                  void removeFromLibrary(item.id);
                  toast(`${item.name} deleted`);
                }}
              />
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </div>
  );
}

function SortMenu({
  order,
  onOrder,
  grouped,
  onGrouped,
  by,
  onBy,
}: {
  order: "desc" | "asc";
  onOrder: (o: "desc" | "asc") => void;
  grouped: boolean;
  onGrouped: (g: boolean) => void;
  by: "date" | "name";
  onBy: (b: "date" | "name") => void;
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
            <Submenu label="Sort by" value={by === "date" ? "Date" : "Name"}>
              <Option checked={by === "date"} label="Date" onClick={() => onBy("date")} />
              <Option checked={by === "name"} label="Name" onClick={() => onBy("name")} />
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
  danger,
  onClick,
}: {
  label: string;
  checked?: boolean;
  danger?: boolean;
  onClick?: () => void;
}) {
  return (
    <Menu.Item
      onClick={onClick}
      className={`flex h-8 items-center gap-1.5 rounded-[10px] px-2.5 outline-none data-[highlighted]:bg-hover ${danger ? "text-danger" : "text-ink"}`}
    >
      <span className="flex-1">{label}</span>
      {checked && <CheckIcon size={14} weight="bold" />}
    </Menu.Item>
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

function relativeAge(at: number) {
  const s = (Date.now() - at) / 1000;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m`;
  if (s < 86_400) return `${Math.round(s / 3600)}h`;
  if (s < 30 * 86_400) return `${Math.round(s / 86_400)}d`;
  if (s < 365 * 86_400) return `${Math.floor(s / (30 * 86_400))}mo`;
  return `${Math.floor(s / (365 * 86_400))}y`;
}
