export type Bot = {
  id: string;
  name: string;
  accent: string;
  accentText: string;
  /** Index into AVATAR_SHAPES; letter avatar when undefined. */
  shape?: number;
  description?: string;
  category?: string;
  /** Connections (see connections.ts) this Bot may use when not all. */
  accountIds?: string[];
  /** False when only `accountIds`; otherwise every connected app, now and later. */
  allApps?: boolean;
  /** Facts the Bot keeps about you and its work, added by you or by the Bot. */
  memory?: string[];
};

/** Mellon, the Chief of Staff: always there, above the others, in no group. */
export const CHIEF_ID = "own";
export const isChief = (botId: string) => botId === CHIEF_ID;

export const bots: Bot[] = [
  {
    id: CHIEF_ID,
    name: "Mellon",
    accent: "var(--c-ink)",
    accentText: "var(--c-on-ink)",
    shape: 0,
  },
  {
    id: "atlas",
    name: "Atlas",
    accent: "#ee620d",
    accentText: "#ffffff",
    shape: 1,
  },
  {
    id: "pilot",
    name: "Pilot",
    accent: "#8351e4",
    accentText: "#ffffff",
    shape: 5,
  },
  {
    id: "nova",
    name: "Nova",
    accent: "#e72e3b",
    accentText: "#ffffff",
    shape: 8,
  },
];

export const AVATAR_COLORS = [
  "var(--c-ink)",
  "#a06b39",
  "#e72e3b",
  "#ee620d",
  "#f29a0e",
  "#e8c000",
  "#3fa266",
  "#20a39e",
  "#1680f3",
  "#8351e4",
  "#e0408a",
  "#8e8e8e",
];

// The avatar wears a brighter tone than the accent used for buttons and
// bubbles (which has to carry white text).
const AVATAR_TONES: Record<string, string> = {
  "#a06b39": "#a27952",
  "#e72e3b": "#ff3e51",
  "#ee620d": "#ff781c",
  "#f29a0e": "#ffaf38",
  "#e8c000": "#ffd400",
  "#3fa266": "#00c972",
  "#20a39e": "#1cc3b0",
  "#1680f3": "#2a92fe",
  "#8351e4": "#a97efe",
  "#e0408a": "#ff5eb1",
  "#8e8e8e": "#959595",
};
export const avatarTone = (accent: string) => AVATAR_TONES[accent.toLowerCase()] ?? accent;

export function textOn(color: string) {
  if (color === "var(--c-ink)") return "var(--c-on-ink)";
  return color === "#e8c000" ? "#1c1c1c" : "#ffffff";
}

export type Chat = {
  id: string;
  botId: string;
  title: string;
  createdAt: number;
  messages: Message[];
  /** Hidden from the tabs and the list, kept under Archived. */
  archived?: boolean;
  /** Messages that wait for the reply in progress, in order. */
  queue?: QueuedMessage[];
  /** The waiting messages stay put until the user lets them go: the reply before
   * them was stopped or failed. */
  held?: boolean;
  /** Stands for the messages up to `upTo` in what the model gets. */
  summary?: { upTo: string; text: string };
  /** The routine that writes in this chat. */
  routineId?: string;
};

export type QueuedMessage = { id: string; content: string; attachments?: Attachment[]; replyTo?: string };

/** An app the Bot connected in a reply, shown as a card in the chat. */
export type AppCard = {
  name: string;
  /** Its MCP server. */
  url: string;
  /** When it is in the catalogue. */
  appId?: string;
};

/** Work Mellon passed to another Bot, and the chat where it is done. */
export type DelegatedTask = { botId: string; chatId: string; title: string };

/** Something the Bot asks with buttons or a form. */
export type Question = {
  title: string;
  fields: QuestionField[];
  /** By field id, once it is answered. */
  answers?: Record<string, string | string[]>;
  /** Not answered, and no longer waited for. */
  closed?: boolean;
  /** What the person wrote in the chat instead. */
  wrote?: string;
};
export type QuestionField = {
  id: string;
  label: string;
  type: "choice" | "multiple" | "text" | "long_text" | "number" | "date";
  options?: { label: string; detail?: string }[];
  required?: boolean;
};

export type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  pending?: boolean;
  attachments?: Attachment[];
  reactions?: string[];
  editedAt?: number;
  replyTo?: string;
  /** When it was sent, in ms. */
  at?: number;
  /** While a reply is on its way: what the Bot is doing, e.g. "Searching the web…". */
  status?: string;
  /** The model turns this reply was made of (text, reasoning, tool calls), replayed
   * as they are in later requests. Dropped when the reply is edited. */
  turns?: unknown[];
  /** The instructions and tools `turns` was made with. The API rejects reasoning
   * replayed after different ones. */
  prompt?: string;
  /** On a reply made with Claude Code: its session, continued by the next reply.
   * Dropped when the chat is edited. */
  session?: string;
  /** On a user message: the note about the Bot (name, role, memory) sent with it. */
  note?: string;
  /** What the Bot asked while it worked on this reply. */
  questions?: Question[];
  /** The apps the Bot connected, or tried to, in this reply. */
  apps?: AppCard[];
  /** The work Mellon passed to other Bots in this reply. */
  tasks?: DelegatedTask[];
  /** On a user message: the routine that sent it, not the person. */
  routine?: string;
  /** On a user message: the Bot that passed this task on, not the person. */
  from?: string;
  /** A reply that did not come through; left out of what the model sees. */
  failed?: boolean;
};

export type Attachment = {
  id: string;
  name: string;
  size: number;
  type: string;
  url?: string;
  /** A chart the Bot made: the page shows in the chat itself. */
  chart?: boolean;
  /** Voice memo: length in seconds, level peaks (0-1) and when each word was heard. */
  memo?: { duration: number; peaks: number[]; words: { w: string; t: number }[] };
};

/** One-line plain preview of a message for quotes and reply banners. */
export function preview(text: string, max = 100) {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[*_`#>$]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}
