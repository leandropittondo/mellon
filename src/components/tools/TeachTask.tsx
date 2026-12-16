import { useState } from "react";
import { botStore, ui } from "../../lib/app";
import type { Bot } from "../../lib/bots";
import { chats } from "../../lib/chats";
import { send } from "../../lib/runs";
import { skillByName, skills } from "../../lib/skills";
import { useStore } from "../../lib/store";
import { view } from "../../lib/view";
import { Field } from "../settings/panes";
import { Button } from "../ui/Button";
import { Switch, TextInput } from "../ui/Controls";
import { Dialog, DialogBody, DialogFooter, DialogHeader } from "../ui/Dialog";
import { toast } from "../ui/Toast";

/** Teaches a Bot a way of doing something, or changes one it knows. */
export function TeachTask({ bot: onScreen }: { bot: Bot }) {
  const teach = useStore(ui, (s) => s.teach);
  const manage = useStore(ui, (s) => s.manageBotId);
  const bot = useStore(botStore, (s) => s.bots.find((b) => b.id === manage)) ?? onScreen;
  const close = () => ui.set({ teach: null });
  return (
    <Dialog open={!!teach} onOpenChange={(o) => !o && close()}>
      {teach && <Form key={teach.id ?? "new"} id={teach.id} bot={bot} fromChat={!manage} onClose={close} />}
    </Dialog>
  );
}

const AREA =
  "selectable w-full resize-none rounded-[10px] bg-elevated px-3 py-2 text-x15 leading-[21px] text-ink shadow-[0_0_0_0.5px_var(--c-border-2)] outline-none placeholder:text-ink-quaternary focus:shadow-[0_0_0_0.5px_var(--c-border-1),0_0_0_3px_var(--c-hover)]";

function Form({ id, bot, fromChat, onClose }: { id?: string; bot: Bot; fromChat: boolean; onClose: () => void }) {
  const old = skills.get(id);
  const [name, setName] = useState(old?.name ?? "");
  const [when, setWhen] = useState(old?.when ?? "");
  const [steps, setSteps] = useState(old?.steps ?? "");
  const [all, setAll] = useState(old ? !old.botId : false);
  const chatHasSomething = !!chats.get(view.get().open[bot.id])?.messages.length;
  const taken = skillByName(bot.id, name);
  const clash = !!taken && taken.id !== id;
  const ready = !!name.trim() && !!steps.trim() && !clash;

  const save = () => {
    const s = { name: name.trim(), when: when.trim(), steps: steps.trim(), botId: all ? undefined : (old?.botId ?? bot.id) };
    if (old) skills.update(old.id, s);
    else skills.add({ ...s, id: crypto.randomUUID(), createdAt: Date.now() });
    toast("Skill saved", { type: "success", description: `Ask ${all ? "any Bot" : bot.name} for “${s.name}”, or just for the task` });
    onClose();
  };

  return (
    <form
      className="flex min-h-0 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) save();
      }}
    >
      <DialogHeader title={old ? "Edit skill" : `Teach ${bot.name} a skill`} />
      <DialogBody className="flex flex-col gap-4">
        {!old && fromChat && chatHasSomething && (
          <div className="flex items-center gap-3 rounded-xl bg-secondary py-2.5 pr-2.5 pl-3.5">
            <span className="flex-1 text-x14 text-ink-secondary">Did you just do it together in this chat?</span>
            <Button
              className="!bg-elevated"
              onClick={() => {
                send(bot.id, "Save what we did in this chat as a skill, so you can do it the same way next time.");
                onClose();
              }}
            >
              Write it from the chat
            </Button>
          </div>
        )}
        <Field label="Name">
          <TextInput autoFocus value={name} maxLength={60} placeholder="Weekly expenses" onChange={(e) => setName(e.target.value)} />
        </Field>
        {clash && <p className="m-0 -mt-2 pl-1 text-x13 text-danger">There is a skill with this name already</p>}
        <Field label="When to use it">
          <TextInput value={when} maxLength={200} placeholder="When I send receipts or ask for the week's expenses" onChange={(e) => setWhen(e.target.value)} />
        </Field>
        <Field label="How to do it">
          <textarea
            value={steps}
            rows={7}
            placeholder={"1. Read each receipt: date, place, amount\n2. Group them by category\n3. Make a spreadsheet with the totals"}
            onChange={(e) => setSteps(e.target.value)}
            className={AREA}
          />
        </Field>
        <label className="flex items-center justify-between px-1 text-x14 text-ink">
          All my Bots can use it
          <Switch checked={all} onChange={setAll} label="All my Bots can use it" />
        </label>
      </DialogBody>
      <DialogFooter>
        <Button size="lg" className="flex-1" onClick={onClose}>
          Cancel
        </Button>
        <Button size="lg" type="submit" variant="primary" className="flex-1" disabled={!ready}>
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}
