import { createCollection } from "./db";

// What the Bots used, from the numbers each reply comes back with: one
// document per day, Bot and model.

export type UsageDay = {
  id: string;
  /** As YYYY-MM-DD, here. */
  day: string;
  botId: string;
  model: string;
  requests: number;
  input: number;
  cached: number;
  output: number;
  /** In US dollars. Missing when the price isn't known. */
  cost?: number;
};

export const usage = createCollection<UsageDay>("usage");

// US dollars per million tokens: input, cached input, input saved for later, output.
const PRICES: Record<string, [number, number, number, number]> = {
  "claude-opus-5-5": [4, 0.2, 5, 20],
  "claude-haiku-5-5": [0.1, 0.01, 0.125, 0.5],
};

export const dayOf = (t: number | Date = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

type Usage = {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  /** What OpenRouter charged. */
  cost?: number | null;
};

// Windows count apart, so they never overwrite each other.
const here = crypto.randomUUID().slice(0, 8);

export function recordUsage(botId: string, model: string, u: Usage) {
  const read = u.cache_read_input_tokens ?? 0;
  const written = u.cache_creation_input_tokens ?? 0;
  const input = u.input_tokens ?? 0;
  const output = u.output_tokens ?? 0;
  const p = PRICES[model];
  const cost = u.cost ?? (p ? (input * p[0] + read * p[1] + written * p[2] + output * p[3]) / 1e6 : undefined);
  const day = dayOf();
  const id = `${day}:${botId}:${model}:${here}`;
  const add = (x: UsageDay): UsageDay => ({
    ...x,
    requests: x.requests + 1,
    input: x.input + input + read + written,
    cached: x.cached + read,
    output: x.output + output,
    cost: cost === undefined ? x.cost : (x.cost ?? 0) + cost,
  });
  if (usage.get(id)) usage.update(id, add);
  else usage.add(add({ id, day, botId, model, requests: 0, input: 0, cached: 0, output: 0 }));
}
