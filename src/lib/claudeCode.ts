import type { Message } from "./bots";
import type { ImageBlock } from "./images";
import { isTauri } from "./tauri";

// Replies through the person's own Claude Code, signed in with their Claude
// plan. The desktop side runs the unmodified `claude` program; Mellon only reads
// its output and never touches the sign-in.


export type ClaudeStatus = {
  installed: boolean;
  loggedIn: boolean;
  authMethod: string | null;
  plan: string | null;
};

export class ClaudeCodeError extends Error {}

export async function claudeStatus(): Promise<ClaudeStatus | null> {
  if (!isTauri) return null;
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<ClaudeStatus>("claude_status");
}

/** One line of Claude Code's stream-json output, the parts Mellon reads. */
export type ClaudeEvent = {
  type: string;
  subtype?: string;
  session_id?: string;
  is_error?: boolean;
  result?: string;
  usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };
  event?: {
    type: string;
    index?: number;
    content_block?: { type: string; name?: string };
    delta?: { type: string; text?: string };
  };
  message?: {
    content?: { type: string; name?: string; input?: unknown; text?: string }[];
  };
};

export type ClaudeContent = { type: "text"; text: string } | ImageBlock;

/** A tool that runs in the app, as an MCP definition. */
export type ClaudeTool = { name: string; description: string; inputSchema: unknown };
export type ClaudeToolResult = {
  ok: boolean;
  content: ({ type: "text"; text: string } | { type: "image"; data: string; mimeType: string })[];
};

/** Runs one turn. Lines arrive as Claude Code prints them. */
export async function runClaude({
  content,
  system,
  sessionId,
  resume,
  signal,
  onEvent,
  tools = [],
  onCall,
  job = false,
  model,
  effort = "low",
}: {
  /** The user message: text and images. */
  content: ClaudeContent[];
  system: string;
  sessionId: string;
  resume: boolean;
  signal: AbortSignal;
  onEvent: (e: ClaudeEvent) => void;
  tools?: ClaudeTool[];
  /** Runs a call to one of `tools`. Calls come one at a time, in order. */
  onCall?: (name: string, input: unknown) => Promise<ClaudeToolResult>;
  /** A one-off job with only `tools`: no web, no memory, nothing saved. */
  job?: boolean;
  model?: string;
  effort?: "low" | "medium";
}): Promise<void> {
  if (!isTauri)
    throw new ClaudeCodeError(
      "Replies with your Claude plan work in the desktop app only.",
    );
  const { invoke, Channel } = await import("@tauri-apps/api/core");
  const runId = crypto.randomUUID();
  const onLine = new Channel<string>();
  onLine.onmessage = (line) => {
    try {
      onEvent(JSON.parse(line));
    } catch {
      // Not JSON: ignore.
    }
  };
  const calls = new Channel<{ id: unknown; name: string; input: unknown }>();
  let queue = Promise.resolve();
  calls.onmessage = ({ id, name, input }) => {
    queue = queue.then(async () => {
      if (signal.aborted) return;
      const r: ClaudeToolResult = await Promise.resolve(onCall?.(name, input)).then(
        (r) => r ?? { ok: false, content: [{ type: "text", text: "Unknown tool." }] },
        (e) => ({ ok: false, content: [{ type: "text", text: e instanceof Error ? e.message : String(e) }] }),
      );
      await invoke("claude_answer", { runId, id, content: r.content, isError: !r.ok }).catch(() => {});
    });
  };
  const stop = () => invoke("claude_cancel", { runId });
  signal.addEventListener("abort", stop, { once: true });
  try {
    await invoke<number>("claude_run", {
      args: { runId, content, system, sessionId, resume, tools, job, model, effort },
      onLine,
      onCall: calls,
    });
  } catch (e) {
    if (signal.aborted) return;
    throw new ClaudeCodeError(String(e));
  } finally {
    signal.removeEventListener("abort", stop);
  }
}

/** Runs a one-off Claude Code job and returns its final text. */
export async function runClaudeJob(job: Pick<Parameters<typeof runClaude>[0], "content" | "system" | "signal" | "model" | "effort" | "tools" | "onCall"> & { onRound?: () => void }) {
  let result = "";
  let failure: string | null = null;
  await runClaude({
    ...job,
    job: true,
    sessionId: crypto.randomUUID(),
    resume: false,
    onEvent: (e) => {
      if (e.type === "stream_event" && e.event?.type === "message_start") job.onRound?.();
      if (e.type !== "result") return;
      if (e.is_error || e.subtype !== "success") failure = e.result || e.subtype || "Claude Code stopped.";
      else result = e.result ?? "";
    },
  });
  if (job.signal.aborted) throw new Error("Stopped by the user.");
  if (failure) throw new ClaudeCodeError(failure);
  return result.trim();
}

/** The text a user message sends: the quote it replies to, its words, the names
 * of its attachments and what its files say. */
export function userText(m: Message, messages: Message[], inFiles = ""): string {
  const quoted = m.replyTo
    ? messages.find((x) => x.id === m.replyTo)?.content
    : undefined;
  const lead = quoted ? `> ${quoted.replace(/\n/g, "\n> ")}\n\n` : "";
  const files = m.attachments?.length
    ? `\n\n[Attached: ${m.attachments.map((a) => a.name).join(", ")}]`
    : "";
  return `${lead}${m.content}${files}${inFiles && `\n\n${inFiles}`}`.trim();
}
