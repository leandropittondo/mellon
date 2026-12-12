import { Popover } from "@base-ui/react/popover";
import { MagnifyingGlassIcon, SmileyIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { EMOJI_GROUPS, QUICK_REACTIONS } from "../../lib/emoji";

// Reaction bar: a pill popover under the toolbar with five quick
// emoji and an "add" button that opens the full picker.
export function ReactionPicker({
  onPick,
  onOpenChange,
  side,
}: {
  onPick: (e: string) => void;
  onOpenChange?: (o: boolean) => void;
  side: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false);
  const change = (o: boolean) => {
    setOpen(o);
    if (!o) setFull(false);
    onOpenChange?.(o);
  };
  const pick = (e: string) => {
    onPick(e);
    change(false);
  };
  return (
    <Popover.Root open={open} onOpenChange={change}>
      <Popover.Trigger aria-label="Add reaction" className={ACTION_BTN}>
        <SmileyIcon size={16} />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          side="bottom"
          align={side === "right" ? "start" : "end"}
          sideOffset={6}
          className="z-40"
        >
          <Popover.Popup className="popover rounded-[22px] bg-elevated shadow-[var(--shadow-popover)] outline-none">
            {full ? (
              <EmojiPicker onPick={pick} />
            ) : (
              <div className="flex items-center gap-0.5 p-1">
                {QUICK_REACTIONS.map((e, i) => (
                  <button
                    key={e}
                    onClick={() => pick(e)}
                    aria-label={`React with ${e}`}
                    className="chip-pop flex size-9 items-center justify-center rounded-full text-[20px] transition-[background-color,transform] duration-[120ms] hover:scale-110 hover:bg-hover active:scale-95"
                    style={{ animationDelay: `${i * 18}ms` }}
                  >
                    {e}
                  </button>
                ))}
                <button
                  onClick={() => setFull(true)}
                  aria-label="More reactions"
                  className="flex size-9 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-hover hover:text-ink"
                >
                  <SmileyPlus />
                </button>
              </div>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function EmojiPicker({ onPick }: { onPick: (e: string) => void }) {
  const [q, setQ] = useState("");
  const groups = EMOJI_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter(([, n]) => n.includes(q.toLowerCase())),
  })).filter((g) => g.items.length);
  return (
    <div className="flex w-[296px] flex-col">
      <label className="m-2 mb-1 flex h-8 items-center gap-1.5 rounded-full bg-secondary px-2.5 text-x14">
        <MagnifyingGlassIcon size={14} className="text-ink-tertiary" />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search emoji"
          className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-ink-tertiary"
        />
      </label>
      <div className="max-h-[260px] overflow-y-auto px-2 pb-2 [scrollbar-width:thin]">
        {groups.length === 0 && (
          <div className="py-6 text-center text-x14 text-ink-tertiary">
            No emoji found
          </div>
        )}
        {groups.map((g) => (
          <div key={g.name}>
            <div className="sticky top-0 bg-elevated px-1 pt-2 pb-1 text-x13 text-ink-tertiary">
              {g.name}
            </div>
            <div className="grid grid-cols-8">
              {g.items.map(([e, n]) => (
                <button
                  key={e}
                  title={n}
                  onClick={() => onPick(e)}
                  className="flex size-9 items-center justify-center rounded-lg text-[20px] transition-colors hover:bg-hover"
                >
                  {e}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SmileyPlus() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 18 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      aria-hidden
    >
      <path d="M15.2 8.1A6.75 6.75 0 1 1 9.9 2.3" />
      <path d="M6.2 10.6c.7.9 1.7 1.4 2.8 1.4s2.1-.5 2.8-1.4" />
      <circle cx="6.6" cy="7.4" r=".5" fill="currentColor" />
      <circle cx="11.4" cy="7.4" r=".5" fill="currentColor" />
      <path d="M14.25 1.5v4.5M12 3.75h4.5" />
    </svg>
  );
}

export const ACTION_BTN =
  "flex size-7 items-center justify-center rounded-full text-ink-tertiary transition-colors duration-[120ms] outline-none hover:bg-hover hover:text-ink data-[popup-open]:bg-hover data-[popup-open]:text-ink";

export function ReactionChips({
  reactions,
  onToggle,
}: {
  reactions: string[];
  onToggle: (e: string) => void;
}) {
  if (!reactions.length) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {reactions.map((e) => (
        <button
          key={e}
          onClick={() => onToggle(e)}
          aria-label={`Remove reaction ${e}`}
          className="chip-pop flex h-7 items-center gap-1 rounded-full bg-accent-soft px-2 text-x13 text-accent shadow-[inset_0_0_0_1px_var(--c-accent-ring)] transition-colors hover:bg-secondary-hover"
        >
          <span className="text-[15px] leading-none">{e}</span>1
        </button>
      ))}
    </div>
  );
}
