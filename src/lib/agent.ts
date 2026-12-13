import Anthropic from "@anthropic-ai/sdk";
import type {
  BetaContentBlock,
  BetaMessage,
  BetaMessageParam,
  BetaToolResultBlockParam,
  BetaToolUnion,
} from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { getApiKey } from "./apiKey";
import { botStore, updateBot } from "./app";
import type { Bot, Message } from "./bots";

export const MODEL = "claude-opus-5-5";
const MEMORY_LIMIT = 40;
const MEMORY_TEXT_LIMIT = 300;

export class MissingKeyError extends Error {}

/** What the Bot is doing right now, in the words the chat shows. */
export type Step =
  | { kind: "thinking" }
  | { kind: "searching"; text: string }
  | { kind: "remembering"; text: string }
  | { kind: "writing" };

// The voice every Bot shares. A Bot's role, in its note, can change the tone.
const VOICE = [
  "Write like a sharp colleague in a chat app, not like a document.",
  "Simple question: answer in one or two short lines. Bigger answer: the takeaway in one sentence first, then a few short bullets with bold labels if they help. No dense paragraphs.",
  "No preamble, no restating the question, no recap, no closing offers like 'let me know if...'. No apologies unless something actually went wrong.",
  "Use plain words. When a technical term is needed, explain it in a few words.",
  "Reply in the language the user writes in.",
  "Never invent facts, numbers, quotes or links. When you are not sure, say so in one line. For anything recent or that changes over time, search the web first.",
].join("\n");

const MEMORY_RULES = [
  "You have a memory that lasts across all chats with this user. Its current contents come in the latest Ownbot note.",
  "Call remember when the user tells you something worth keeping for later: a preference, a fact about them or their work, a standing instruction, or when they say to remember something. One short fact per call, in the user's language. Do not save what is already there, small talk, or one-off details.",
  "Call forget when the user asks you to forget something or a saved fact turns out wrong, quoting the saved text exactly.",
  "Use what is in memory naturally. Don't announce that you saved or used a memory unless the user asked you to remember something; then confirm in a few words.",
].join("\n");

// The system prompt never changes, so the cached prefix and earlier reasoning
// stay valid. The Bot's name, role, memory and the date travel in a note that
// joins the conversation whenever they change (see profileNote).
const SYSTEM = [
  "You are a personal Bot in the Ownbot app. You belong to one user and talk with them in a chat. Your name, your role and your memory come in notes from Ownbot; the latest note is current.",
  VOICE,
  MEMORY_RULES,
].join("\n\n");

function profileNote(bot: Bot): string {
  const memory = bot.memory ?? [];
  return [
    "Ownbot note (not from the user):",
    `Your name: ${bot.name}.`,
    bot.description ? `Your role, set by the user: ${bot.description}` : "",
    memory.length
      ? `Your memory:\n${memory.map((m) => `- ${m}`).join("\n")}`
      : "Your memory is empty.",
    `Today is ${new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}.`,
  ]
    .filter(Boolean)
    .join("\n");
}

const TOOLS: BetaToolUnion[] = [
  { type: "web_search_20260318", name: "web_search", max_uses: 3 },
  {
    name: "remember",
    description:
      "Save one short fact to your memory so you know it in every later chat.",
    eager_input_streaming: true,
    input_schema: {
      type: "object",
      properties: {
        text: { type: "string", description: "The fact, one sentence." },
      },
      required: ["text"],
    },
  },
  {
    name: "forget",
    description: "Remove one fact from your memory. Quote it exactly as saved.",
    eager_input_streaming: true,
    input_schema: {
      type: "object",
      properties: {
        text: { type: "string", description: "The saved fact, word for word." },
      },
      required: ["text"],
    },
  },
];

function textOf(input: unknown): string | null {
  if (!input || typeof input !== "object") return null;
  const t = (input as { text?: unknown }).text;
  return typeof t === "string" && t.trim()
    ? t.trim().slice(0, MEMORY_TEXT_LIMIT)
    : null;
}

function runTool(
  botId: string,
  name: string,
  input: unknown,
): { ok: boolean; result: string } {
  const text = textOf(input);
  if (!text)
    return { ok: false, result: 'Invalid input: expected {"text": string}.' };
  const bot = botStore.get().bots.find((b) => b.id === botId);
  if (!bot) return { ok: false, result: "This Bot no longer exists." };
  const memory = bot.memory ?? [];
  if (name === "remember") {
    if (memory.some((m) => m.toLowerCase() === text.toLowerCase()))
      return { ok: true, result: "Already saved." };
    if (memory.length >= MEMORY_LIMIT)
      return {
        ok: false,
        result: `Memory is full (${MEMORY_LIMIT} facts). Forget an old fact first.`,
      };
    updateBot(botId, { memory: [...memory, text] });
    return { ok: true, result: "Saved." };
  }
  if (name === "forget") {
    const left = memory.filter((m) => m.toLowerCase() !== text.toLowerCase());
    if (left.length === memory.length)
      return { ok: false, result: "No saved fact matches that text." };
    updateBot(botId, { memory: left });
    return { ok: true, result: "Forgotten." };
  }
  return { ok: false, result: `Unknown tool ${name}.` };
}

function quote(s: string, max = 48) {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

// The status line comes from what the Bot does, not from the model's words.
function stepFor(block: BetaContentBlock): Step | null {
  if (block.type === "server_tool_use") {
    const input = block.input as { query?: string; url?: string } | undefined;
    if (block.name === "web_search" && input?.query)
      return {
        kind: "searching",
        text: `Searching the web for “${quote(input.query)}”…`,
      };
    if (block.name === "web_fetch" && input?.url) {
      let host = input.url;
      try {
        host = new URL(input.url).host;
      } catch {
        // keep the raw text
      }
      return { kind: "searching", text: `Visiting ${host}…` };
    }
    return { kind: "searching", text: "Reviewing what it found…" };
  }
  if (block.type === "web_search_tool_result")
    return { kind: "searching", text: "Reviewing what it found…" };
  if (block.type === "tool_use")
    return {
      kind: "remembering",
      text:
        block.name === "forget"
          ? "Updating its memory…"
          : "Saving to its memory…",
    };
  return null;
}

/** The API conversation for a chat: each reply replays the exact turns it was
 * made of, and each note goes back where it was sent, so the history only ever
 * grows at the end. */
export function history(messages: Message[]): BetaMessageParam[] {
  const out: BetaMessageParam[] = [];
  for (const m of messages) {
    if (m.pending || m.failed) continue;
    if (m.role === "user") {
      const quoted = m.replyTo
        ? messages.find((x) => x.id === m.replyTo)?.content
        : undefined;
      const lead = quoted ? `> ${quoted.replace(/\n/g, "\n> ")}\n\n` : "";
      const files = m.attachments?.length
        ? `\n\n[Attached: ${m.attachments.map((a) => a.name).join(", ")}]`
        : "";
      const text = (lead + m.content + files).trim();
      if (text) out.push({ role: "user", content: text });
      if (m.note) out.push({ role: "system", content: m.note });
    } else if (m.turns?.length) out.push(...(m.turns as BetaMessageParam[]));
    else if (m.content.trim())
      out.push({ role: "assistant", content: m.content });
  }
  return out;
}

export async function reply({
  botId,
  messages,
  signal,
  onText,
  onStep,
}: {
  botId: string;
  /** The chat so far, ending with the user's new message. */
  messages: Message[];
  signal: AbortSignal;
  onText: (delta: string) => void;
  onStep: (step: Step) => void;
}): Promise<{ turns: BetaMessageParam[]; refused: boolean; note?: string }> {
  const apiKey = (await getApiKey())?.trim();
  if (!apiKey) throw new MissingKeyError("No API key");
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const bot = botStore.get().bots.find((b) => b.id === botId);
  if (!bot) throw new Error("Bot not found");

  // A note goes after the new message only when the Bot's profile changed
  // since the last one this chat delivered.
  const delivered = [...messages].reverse().find((m) => m.note)?.note;
  const fresh = profileNote(bot);
  const note = fresh !== delivered ? fresh : undefined;
  const convo = history(messages);
  if (note) convo.push({ role: "system", content: note });

  const turns: BetaMessageParam[] = [];
  let retries = 0;
  onStep({ kind: "thinking" });

  for (let round = 0; round < 8; round++) {
    const stream = client.beta.messages.stream(
      {
        model: MODEL,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low" },
        cache_control: { type: "ephemeral" },
        system: SYSTEM,
        tools: TOOLS,
        messages: [...convo, ...turns],
      },
      { signal },
    );
    let wrote = false;
    stream.on("text", (delta) => {
      if (!wrote) onStep({ kind: "writing" });
      wrote = true;
      onText(delta);
    });
    stream.on("contentBlock", (block) => {
      const step = stepFor(block);
      if (step) onStep(step);
    });
    stream.on("streamEvent", (event) => {
      // Show the search as soon as it starts, not when its query is complete.
      if (
        event.type === "content_block_start" &&
        event.content_block.type === "server_tool_use"
      )
        onStep({ kind: "searching", text: "Searching the web…" });
    });

    let message: BetaMessage;
    try {
      message = await stream.finalMessage();
      retries = 0;
    } catch (err) {
      // Retry a dropped connection or an unparseable tool input, not API errors.
      if (signal.aborted || err instanceof Anthropic.APIError || retries++ >= 2)
        throw err;
      continue;
    }

    // A refusal can cut a tool call off mid-input: never run that turn's tools.
    if (message.stop_reason === "refusal")
      return { turns, refused: true, note };
    turns.push({ role: "assistant", content: message.content });
    if (message.stop_reason === "pause_turn") continue;

    const calls = message.content.filter((b) => b.type === "tool_use");
    if (message.stop_reason !== "tool_use" || calls.length === 0) break;
    if (wrote) onText("\n\n");

    const results: BetaToolResultBlockParam[] = calls.map((c) => {
      const { ok, result } = runTool(botId, c.name, c.input);
      return {
        type: "tool_result",
        tool_use_id: c.id,
        content: result,
        is_error: !ok,
      };
    });
    turns.push({ role: "user", content: results });
    onStep({ kind: "thinking" });
  }
  return { turns, refused: false, note };
}

/** A failed reply, in words for the chat. */
export function friendlyError(e: unknown): string {
  if (e instanceof MissingKeyError)
    return "I need an Anthropic API key before I can reply. Add one in Settings, under Bot.";
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError)
    return "That API key didn't work. Check it in Settings, under Bot.";
  if (e instanceof Anthropic.RateLimitError)
    return "Too many requests right now. Try again in a minute.";
  if (e instanceof Anthropic.APIConnectionError)
    return "I couldn't reach Claude. Check your connection and try again.";
  if (e instanceof Anthropic.APIError && (e.status ?? 0) >= 500)
    return "Claude is having trouble right now. Try again in a moment.";
  return `Something went wrong: ${e instanceof Error ? e.message : String(e)}`;
}
