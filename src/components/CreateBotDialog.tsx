import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { addBot, botStore, moveToFolder, ui } from "../lib/app";
import { AVATAR_COLORS, textOn , avatarTone } from "../lib/bots";
import { useStore } from "../lib/store";
import { AVATAR_SHAPES, AvatarShape } from "./BotAvatar";
import { AvatarPicker } from "./AvatarPicker";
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
  const group = useStore(ui, (s) => s.createBotIn);
  const groupName = useStore(botStore, (s) => s.sections.find((g) => g.id === group)?.name);
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [shape, setShape] = useState(() =>
    Math.floor(Math.random() * AVATAR_SHAPES.length),
  );
  const [color, setColor] = useState(7);
  const fill = AVATAR_COLORS[color];

  function close() {
    ui.set({ createBotOpen: false, createBotIn: null });
  }

  function create() {
    const id = crypto.randomUUID();
    addBot({
      id,
      name: name.trim(),
      accent: fill,
      accentText: textOn(fill),
      shape,
      ...(role.trim() ? { description: role.trim() } : {}),
    });
    if (group) moveToFolder(id, group);
    close();
    setName("");
    setRole("");
    onCreated(id);
    toast(`${name.trim()} is ready`, { type: "success" });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogHeader title={groupName ? `New Bot in ${groupName}` : "Create new Bot"} />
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
          <label htmlFor="bot-role" className="mt-2.5 pl-1 text-x13 text-ink-secondary">
            What it does
          </label>
          <TextInput
            id="bot-role"
            maxLength={160}
            placeholder="Mellon uses this to pass it work"
            value={role}
            onChange={(e) => setRole(e.target.value)}
          />
          {/* Return sends a form with two fields only when it has a button. */}
          <button type="submit" hidden />
        </form>
        <span className="mt-4 mb-1.5 pl-1 text-x13 text-ink-secondary">
          Avatar
        </span>
        <div className="rounded-xl bg-elevated p-3 shadow-[0_0_0_0.5px_var(--c-border-2)]">
          <AvatarPicker shape={shape} color={color} onShape={setShape} onColor={setColor} />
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
