import { createCollection } from "./db";

// Ways of doing something the person taught, in words. The Bot sees the list in
// its note and reads the steps when one fits.

export type Skill = {
  id: string;
  name: string;
  /** When to use it. */
  when: string;
  steps: string;
  /** The only Bot that has it; all of them without it. */
  botId?: string;
  createdAt: number;
};

export const skills = createCollection<Skill>("skills");

export const skillsOf = (botId: string) => skills.all().filter((s) => !s.botId || s.botId === botId);

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const skillByName = (botId: string, name: string) => skillsOf(botId).find((s) => same(s.name, name));

/** Saves a skill; one with the same name is replaced. */
export function saveSkill(botId: string, { name, when, steps, all }: { name: string; when: string; steps: string; all?: boolean }) {
  const old = skillByName(botId, name);
  if (old) skills.update(old.id, { name: name.trim(), when, steps });
  else skills.add({ id: crypto.randomUUID(), name: name.trim(), when, steps, ...(all ? {} : { botId }), createdAt: Date.now() });
  return !old;
}
