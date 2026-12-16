import Anthropic from "@anthropic-ai/sdk";
import type {
  BetaContentBlock,
  BetaContentBlockParam,
  BetaMessageParam,
  BetaMessageStreamParams,
  BetaToolResultBlockParam,
  BetaUsage,
} from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { getApiKey } from "./apiKey";
import { prefs } from "./app";

// The two ways to reply with an API key. OpenRouter speaks Anthropic's Messages
// format, so both share one client and differ only in what is below.

export class MissingKeyError extends Error {}

export type Api = {
  client: Anthropic;
  model: string;
  /** Judges risky clicks in computer use. */
  riskModel: string;
  /** Who gets what the Bot sees, for the person. */
  name: string;
  /** Has Anthropic's own computer use tools. */
  computerToolset: boolean;
  /** Sent with every request. */
  params: Partial<BetaMessageStreamParams>;
  /** A reply as it goes into the history. */
  toHistory: (content: BetaContentBlock[]) => BetaMessageParam[];
  /** Counts what a request used. */
  used?: (usage: BetaUsage, model: string) => void;
};

const OPENROUTER_MODEL = "deepseek/deepseek-v4.1-flash-1214";

// OpenRouter refuses the SDK's extra headers in requests from a web view.
const ALLOWED_HEADERS = ["accept", "authorization", "content-type"];
const plainFetch: typeof fetch = (url, init) => {
  const all = new Headers(init?.headers);
  const headers = new Headers();
  for (const name of ALLOWED_HEADERS) {
    const value = all.get(name);
    if (value) headers.set(name, value);
  }
  return fetch(url, { ...init, headers });
};

// OpenRouter returns what a search found only as citations, and drops them when
// the reply is sent back: the model then denies having searched. Kept as a tool
// call with its result, the search stays in the conversation.
function searchesAsToolCalls(content: BetaContentBlock[]): BetaMessageParam[] {
  const out: BetaMessageParam[] = [];
  let blocks: BetaContentBlockParam[] = [];
  let found: { id: string; sources: string[] }[] = [];
  const flush = () => {
    if (!found.length) return;
    const results = found.map(
      (f): BetaToolResultBlockParam => ({
        type: "tool_result",
        tool_use_id: f.id,
        content: f.sources.join("\n\n") || "No results.",
      }),
    );
    out.push({ role: "assistant", content: blocks }, { role: "user", content: results });
    blocks = [];
    found = [];
  };
  for (const b of content) {
    if (b.type === "server_tool_use") {
      blocks.push({ type: "tool_use", id: b.id, name: b.name, input: b.input });
      found.push({ id: b.id, sources: [] });
    } else if (b.type === "text" && !b.text) {
      for (const c of b.citations ?? [])
        if (c.type === "web_search_result_location")
          found[found.length - 1]?.sources.push(`${c.title ?? ""}\n${c.url}\n${c.cited_text}`);
    } else {
      flush();
      blocks.push(b);
    }
  }
  flush();
  if (blocks.length) out.push({ role: "assistant", content: blocks });
  return out;
}

/** The API chosen in Settings, ready to use. */
export async function openApi(): Promise<Api> {
  const openRouter = prefs.get().replyWith === "openrouter";
  const key = (await getApiKey(openRouter ? "openrouter" : "anthropic"))?.trim();
  if (!key) throw new MissingKeyError("No API key");
  if (openRouter)
    return {
      client: new Anthropic({
        apiKey: null,
        authToken: key,
        baseURL: "https://openrouter.ai/api",
        fetch: plainFetch,
        dangerouslyAllowBrowser: true,
      }),
      model: OPENROUTER_MODEL,
      riskModel: OPENROUTER_MODEL,
      name: "DeepSeek, through OpenRouter",
      computerToolset: false,
      // Only hosts that don't keep or train on what is sent.
      params: { provider: { data_collection: "deny" } } as Partial<BetaMessageStreamParams>,
      toHistory: searchesAsToolCalls,
    };
  return {
    client: new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true }),
    model: "claude-opus-5-5",
    riskModel: "claude-haiku-5-5",
    name: "Claude",
    computerToolset: true,
    params: { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" },
    toHistory: (content) => [{ role: "assistant", content }],
  };
}
