import { prefs, ui } from "../../lib/app";
import { useStore } from "../../lib/store";
import { Kbd } from "../ui/Controls";
import { Dialog, DialogBody, DialogHeader } from "../ui/Dialog";

export function ShortcutsDialog() {
  const open = useStore(ui, (s) => s.shortcutsOpen);
  const cmdEnter = useStore(prefs, (s) => s.cmdEnter);
  const groups: [string, [string, string[]][]][] = [
    [
      "General",
      [
        ["New thread", ["⌘", "N"]],
        ["Next or previous thread", ["⌃", "Tab"]],
        ["Settings", ["⌘", ","]],
        ["Summon", ["⌥", "Space"]],
        ["Talk from any app (hold)", ["⌃", "Space"]],
        ["Record or stop a meeting", ["⌥", "M"]],
        ["Keyboard shortcuts", ["⌘", "/"]],
      ],
    ],
    [
      "Bots",
      [
        ["Show or hide the list of Bots", ["⌃", "⌘", "S"]],
        ["Next or previous Bot on home", ["Tab", "←", "→"]],
        ["Previous or next Bot", ["⌥", "↑", "↓"]],
        ["Go to Bot 1 to 9", ["⌘", "1-9"]],
        ["Back or forward", ["⌘", "[", "]"]],
        ["Customize Bot", ["⌘", "I"]],
        ["New Bot", ["⇧", "⌘", "N"]],
        ["Delete Bot", ["⌫"]],
      ],
    ],
    [
      "Chat",
      [
        ["Send message", cmdEnter ? ["⌘", "↵"] : ["↵"]],
        ["New line", cmdEnter ? ["↵"] : ["⇧", "↵"]],
        ["Focus message field", ["⌘", "L"]],
        ["Dictate", ["⌘", "D"]],
        ["Stop response", ["Esc"]],
        ["Cancel reply", ["Esc"]],
        ["Close dialog or card", ["Esc"]],
      ],
    ],
  ];
  return (
    <Dialog open={open} onOpenChange={(o) => ui.set({ shortcutsOpen: o })} size="md">
      <DialogHeader title="Keyboard shortcuts" />
      <DialogBody className="pb-4">
        {groups.map(([title, rows]) => (
          <section key={title} className="mb-3">
            <h3 className="m-0 px-1 pb-1.5 text-x13 font-normal text-ink-secondary">{title}</h3>
            <div className="overflow-hidden rounded-[12px] shadow-[inset_0_0_0_0.5px_var(--c-border-3)]">
              {rows.map(([label, keys], i) => (
                <div key={label} className={`flex h-11 items-center justify-between px-4 ${i ? "border-t-[0.5px] border-border-3" : ""}`}>
                  <span className="text-x14 text-ink">{label}</span>
                  <span className="flex gap-1">
                    {keys.map((k) => (
                      <Kbd key={k}>{k}</Kbd>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </section>
        ))}
      </DialogBody>
    </Dialog>
  );
}
