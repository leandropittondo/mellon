export type Bot = {
  id: string;
  name: string;
  accent: string;
  accentText: string;
  /** Index into AVATAR_SHAPES; letter avatar when undefined. */
  shape?: number;
  description?: string;
  category?: string;
  /** App ids from APPS this Bot may use. */
  connectors?: string[];
  /** Accounts (see AppAccount) this Bot may use, across its apps. */
  accountIds?: string[];
  /** Use every connected app and account, now and later. */
  allApps?: boolean;
  /** Facts the Bot keeps about you and its work, added by you or by the Bot. */
  memory?: string[];
};

export const bots: Bot[] = [
  {
    id: "own",
    name: "Ownbot",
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

/** One authorized sign-in to an app. An app can have several, e.g. a work and
 * a personal Notion. */
export type AppAccount = { id: string; appId: string; name: string };

export type Chat = {
  id: string;
  botId: string;
  title: string;
  createdAt: number;
  messages: Message[];
  /** Hidden from the tabs and the list, kept under Archived. */
  archived?: boolean;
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
};

export type Attachment = {
  id: string;
  name: string;
  size: number;
  type: string;
  url?: string;
  /** Voice memo: length in seconds, level peaks (0-1) and when each word was heard. */
  memo?: { duration: number; peaks: number[]; words: { w: string; t: number }[] };
};

const reply = `This is a **placeholder reply** while the model layer is not wired yet.

- Messages fade in with a short rise and blur.
- The composer grows with the text.
- Code renders in a monospaced block:

\`\`\`ts
const answer = await bot.send(prompt);
\`\`\`

Inline math works too: $E = mc^2$.`;

// Simulates token streaming until a real provider is connected.
export async function* fakeStream(signal: AbortSignal): AsyncGenerator<string> {
  await sleep(700, signal);
  const tokens = reply.match(/\s*\S+/g) ?? [];
  for (const t of tokens) {
    await sleep(18 + Math.random() * 30, signal);
    yield t;
  }
}

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const id = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(id);
      reject(new DOMException("aborted", "AbortError"));
    });
  });
}

/** One-line plain preview of a message for quotes and reply banners. */
export function preview(text: string, max = 100) {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[*_`#>$]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}
