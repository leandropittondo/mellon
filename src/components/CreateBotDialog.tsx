import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { addBot, ui } from "../lib/app";
import { AVATAR_COLORS, textOn , avatarTone } from "../lib/bots";
import { useStore } from "../lib/store";
import { AVATAR_SHAPES, AvatarShape } from "./BotAvatar";
import { Button } from "./ui/Button";
import { TextInput } from "./ui/Controls";
import { Dialog, DialogBody, DialogFooter, DialogHeader } from "./ui/Dialog";
import { toast } from "./ui/Toast";

// Layout: 440px dialog, centered title, large avatar preview, name
// field, then one card holding the shape grid and a row of color swatches.
export function CreateBotDialog({
  onCreated,
}: {
  onCreated: (id: string) => void;
}) {
  const open = useStore(ui, (s) => s.createBotOpen);
  const [name, setName] = useState("");
  const [shape, setShape] = useState(() =>
    Math.floor(Math.random() * AVATAR_SHAPES.length),
  );
  const [color, setColor] = useState(7);
  const fill = AVATAR_COLORS[color];

  function close() {
    ui.set({ createBotOpen: false });
  }

  function create() {
    const id = crypto.randomUUID();
    addBot({
      id,
      name: name.trim(),
      accent: fill,
      accentText: textOn(fill),
      shape,
    });
    close();
    setName("");
    onCreated(id);
    toast(`${name.trim()} is ready`, { type: "success" });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => ui.set({ createBotOpen: o })}>
      <DialogHeader title="Create new Bot" />
      <DialogBody className="flex flex-col pb-1">
        <div
          className="flex h-[88px] items-center justify-center"
          style={{ ["--avatar-eye" as string]: textOn(fill) }}
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={shape}
              initial={{ scale: 0.6, opacity: 0, rotate: -12 }}
              animate={{ scale: 1, opacity: 1, rotate: 0 }}
              exit={{ scale: 0.6, opacity: 0, rotate: 12 }}
              transition={{ type: "spring", stiffness: 500, damping: 25 }}
              className="inline-flex"
            >
              <AvatarShape shape={shape} color={avatarTone(fill)} size={64} follow="always" />
            </motion.span>
          </AnimatePresence>
        </div>
        <form
          className="mt-3 flex flex-col gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) create();
          }}
        >
          <label
            htmlFor="bot-name"
            className="pl-1 text-x13 text-ink-secondary"
          >
            Name
          </label>
          <TextInput
            id="bot-name"
            autoFocus
            maxLength={40}
            placeholder="Name your Bot"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </form>
        <span className="mt-4 mb-1.5 pl-1 text-x13 text-ink-secondary">
          Avatar
        </span>
        <div className="flex flex-col gap-3 rounded-xl bg-elevated p-3 shadow-[0_0_0_0.5px_var(--c-border-2)]">
          {/* Scrolls sideways; the edges fade so more shapes read as "keep going". */}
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
                onClick={() => setShape(i)}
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
          <div
            className="flex justify-between"
            role="radiogroup"
            aria-label="Color"
          >
            {AVATAR_COLORS.map((c, i) => (
              <button
                key={c}
                role="radio"
                aria-checked={i === color}
                aria-label={`Color ${i + 1}`}
                onClick={() => setColor(i)}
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
      </DialogBody>
      <DialogFooter>
        <Button size="lg" className="flex-1" onClick={close}>
          Cancel
        </Button>
        <Button
          size="lg"
          variant="primary"
          className="flex-1"
          disabled={!name.trim()}
          onClick={create}
        >
          Create
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
