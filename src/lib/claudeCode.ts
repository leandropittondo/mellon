import type { Message } from "./bots";

// Replies through the person's own Claude Code, signed in with their Claude
// plan. The desktop side runs the unmodified `claude` program; Ownbot only reads
// its output and never touches the sign-in.

const isTauri = () => "__TAURI_INTERNALS__" in window;

export type ClaudeStatus = {
  installed: boolean;
  loggedIn: boolean;
  authMethod: string | null;
  plan: string | null;
};

export class ClaudeCodeError extends Error {}

export async function claudeStatus(): Promise<ClaudeStatus | null> {
  if (!isTauri()) return null;
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<ClaudeStatus>("claude_status");
}

/** One line of Claude Code's stream-json output, the parts Ownbot reads. */
export type ClaudeEvent = {
  type: string;
  subtype?: string;
  session_id?: string;
  is_error?: boolean;
  result?: string;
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

/** Runs one turn. Lines arrive as Claude Code prints them. */
export async function runClaude({
  prompt,
  system,
  sessionId,
  resume,
  signal,
  onEvent,
}: {
  prompt: string;
  system: string;
  sessionId: string;
  resume: boolean;
  signal: AbortSignal;
  onEvent: (e: ClaudeEvent) => void;
}): Promise<void> {
  if (!isTauri())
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
  const stop = () => invoke("claude_cancel", { runId });
  signal.addEventListener("abort", stop, { once: true });
  try {
    await invoke<number>("claude_run", {
      args: { runId, prompt, system, sessionId, resume },
      onLine,
    });
  } catch (e) {
    if (signal.aborted) return;
    throw new ClaudeCodeError(String(e));
  } finally {
    signal.removeEventListener("abort", stop);
  }
}

/** The text a user message sends: the quote it replies to, then its words and
 * the names of its attachments. */
export function userText(m: Message, messages: Message[]): string {
  const quoted = m.replyTo
    ? messages.find((x) => x.id === m.replyTo)?.content
    : undefined;
  const lead = quoted ? `> ${quoted.replace(/\n/g, "\n> ")}\n\n` : "";
  const files = m.attachments?.length
    ? `\n\n[Attached: ${m.attachments.map((a) => a.name).join(", ")}]`
    : "";
  return (lead + m.content + files).trim();
}
