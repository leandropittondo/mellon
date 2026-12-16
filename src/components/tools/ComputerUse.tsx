import { ui } from "../../lib/app";
import { useStore } from "../../lib/store";
import { Button } from "../ui/Button";
import { Dialog, DialogBody, DialogDescription, DialogFooter, DialogHeader } from "../ui/Dialog";

/** Asks the person to approve what the Bot is about to do in an app. */
export function ComputerAsk() {
  const ask = useStore(ui, (s) => s.asks[0]);
  return (
    <Dialog open={!!ask} onOpenChange={(o) => !o && ask?.answer(false)} size="md">
      {ask && (
        <>
          <DialogHeader title={ask.title} />
          <DialogBody>
            <DialogDescription className="selectable break-words whitespace-pre-wrap">{ask.detail}</DialogDescription>
            {ask.image && <img src={ask.image} alt="" className="mt-3 w-full rounded-xl shadow-[0_0_0_0.5px_var(--c-border-2)]" />}
          </DialogBody>
          <DialogFooter>
            <Button className="flex-1" autoFocus onClick={() => ask.answer(false)}>
              Don't allow
            </Button>
            <Button variant="primary" className="flex-1" onClick={() => ask.answer(true)}>
              {ask.allow}
            </Button>
          </DialogFooter>
        </>
      )}
    </Dialog>
  );
}

export const hudText = new URLSearchParams(location.search).get("hud");

/** The small window on top of every app while the Bot uses one. */
export function ComputerHud() {
  document.documentElement.classList.add("picker-root");
  return (
    <div className="flex h-full items-center justify-center p-1">
      <div className="flex h-10 max-w-full items-center gap-2.5 rounded-full bg-[#1c1c1c] pr-1.5 pl-4 text-[13px] text-white shadow-[0_4px_12px_rgb(0_0_0/0.3)]">
        <span className="size-2 shrink-0 animate-pulse rounded-full bg-[#e72e3b]" />
        <span className="min-w-0 truncate">{hudText}</span>
        <button
          onClick={() => import("@tauri-apps/api/event").then((m) => m.emit("computer:stop"))}
          className="h-7 shrink-0 rounded-full bg-white/15 px-3 font-medium transition-colors hover:bg-white/25"
        >
          Stop (Esc)
        </button>
      </div>
    </div>
  );
}
