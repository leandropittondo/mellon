import { botStore, ui } from "../lib/app";
import { closeBrowser } from "../lib/browser";
import { chats } from "../lib/chats";
import { library, removeFromLibrary } from "../lib/library";
import { routines } from "../lib/routines";
import { stop } from "../lib/runs";
import { skills } from "../lib/skills";
import { useStore } from "../lib/store";
import { BotAvatar } from "./BotAvatar";
import { Button } from "./ui/Button";
import { Dialog, DialogBody, DialogFooter, DialogHeader } from "./ui/Dialog";
import { toast } from "./ui/Toast";

/** Everything that belongs to a Bot. The files of its chats go at the next start. */
function removeAll(id: string) {
  const mine = chats.all().filter((c) => c.botId === id);
  mine.forEach((c) => stop(c.id));
  routines.remove(...routines.all().filter((r) => r.botId === id).map((r) => r.id));
  skills.remove(...skills.all().filter((x) => x.botId === id).map((x) => x.id));
  chats.remove(...mine.map((c) => c.id));
  library.all().filter((x) => x.botId === id).forEach((x) => void removeFromLibrary(x.id));
  closeBrowser(id).catch(console.warn);
}

// One confirmation for every way to delete a Bot: right-click in the crew,
// the switcher menu, or the end of the Bot's settings.
export function DeleteBotDialog({ onDeleted }: { onDeleted: (id: string) => void }) {
  const id = useStore(ui, (s) => s.deleteBotId);
  const bot = useStore(botStore, (s) => s.bots.find((b) => b.id === id));
  const close = () => ui.set({ deleteBotId: null });
  return (
    <Dialog open={!!bot} onOpenChange={(o) => !o && close()} size="sm">
      {bot && (
        <>
          <div className="flex justify-center pt-6">
            <BotAvatar bot={bot} size={48} follow={false} />
          </div>
          <DialogHeader title={`Delete ${bot.name}?`} />
          <DialogBody>
            <p className="m-0 text-center text-x14 text-ink-secondary">
              Its chats, files, routines and memory go with it. This can't be undone.
            </p>
          </DialogBody>
          <DialogFooter>
            <Button className="flex-1" onClick={close}>
              Cancel
            </Button>
            {/* Focused first, so Return confirms and Esc cancels. */}
            <Button
              autoFocus
              variant="danger"
              className="flex-1"
              onClick={() => {
                removeAll(bot.id);
                botStore.set((s) => ({
                  bots: s.bots.filter((b) => b.id !== bot.id),
                  unread: s.unread.filter((x) => x !== bot.id),
                  sections: s.sections
                    .map((x) => ({ ...x, botIds: x.botIds.filter((b) => b !== bot.id) }))
                    .filter((x) => x.botIds.length),
                }));
                ui.set({ deleteBotId: null, manageBotId: null });
                onDeleted(bot.id);
                toast(`${bot.name} deleted`);
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </>
      )}
    </Dialog>
  );
}
