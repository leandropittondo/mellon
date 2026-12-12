import { PauseIcon, PlayIcon, StopIcon } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { ui } from "../../lib/app";
import { useStore } from "../../lib/store";
import { spring } from "../../lib/motion";
import { Button } from "../ui/Button";
import { TextInput } from "../ui/Controls";
import { Dialog, DialogBody, DialogFooter, DialogHeader } from "../ui/Dialog";
import { toast } from "../ui/Toast";

// Teach a task: a recording HUD floats over the window while you show the Bot
// what to do; stopping asks for a name. Screen capture itself is not wired yet.
export function TeachTask({ botName }: { botName: string }) {
  const recording = useStore(ui, (s) => s.teachOpen);
  const [paused, setPaused] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");

  useEffect(() => {
    if (!recording) return;
    setSeconds(0);
    setPaused(false);
  }, [recording]);

  useEffect(() => {
    if (!recording || paused) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [recording, paused]);

  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const stop = () => {
    ui.set({ teachOpen: false });
    setName("");
    setNaming(true);
  };

  return (
    <>
      <AnimatePresence>
        {recording && (
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            transition={spring.pill}
            className="fixed top-14 left-1/2 z-40 flex h-11 -translate-x-1/2 items-center gap-2 rounded-full bg-ink pr-1.5 pl-4 text-on-ink shadow-[var(--shadow-popover)]"
          >
            <span className={`size-2.5 rounded-full bg-[#e72e3b] ${paused ? "" : "animate-pulse"}`} />
            <span className="text-x14">{paused ? "Paused" : `Teaching ${botName}`}</span>
            <span className="w-9 text-x14 tabular-nums opacity-60">{time}</span>
            <button
              aria-label={paused ? "Resume" : "Pause"}
              onClick={() => setPaused((p) => !p)}
              className="flex size-8 items-center justify-center rounded-full bg-on-ink/10 transition-colors hover:bg-on-ink/20"
            >
              {paused ? <PlayIcon size={14} weight="fill" /> : <PauseIcon size={14} weight="fill" />}
            </button>
            <button
              aria-label="Stop recording"
              onClick={stop}
              className="flex h-8 items-center gap-1.5 rounded-full bg-on-ink px-3 text-x13 font-medium text-ink transition-opacity hover:opacity-90"
            >
              <StopIcon size={12} weight="fill" className="text-[#e72e3b]" />
              Done
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <Dialog open={naming} onOpenChange={setNaming} size="sm">
        <DialogHeader title="Name this task" />
        <DialogBody>
          <TextInput
            autoFocus
            value={name}
            placeholder="e.g. File weekly expenses"
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && name.trim() && save()}
          />
          <p className="m-0 mt-2 text-x13 text-ink-tertiary">{time} recorded. {botName} can repeat it when you ask.</p>
        </DialogBody>
        <DialogFooter>
          <Button className="flex-1" onClick={() => setNaming(false)}>
            Discard
          </Button>
          <Button variant="primary" className="flex-1" disabled={!name.trim()} onClick={save}>
            Save
          </Button>
        </DialogFooter>
      </Dialog>
    </>
  );

  function save() {
    setNaming(false);
    toast("Task saved", { type: "success", description: `${botName} learned "${name.trim()}"` });
  }
}
