export type AppCategory = "Productivity" | "Communication" | "Developer" | "Finance" | "Files";

export type App = {
  id: string;
  name: string;
  blurb: string;
  category: AppCategory;
  /** Tile color; apps are drawn as monogram tiles, not brand logos. */
  color: string;
  recommended?: boolean;
  /** Its MCP server. */
  url: string;
  /** How it signs in: on its own page ("oauth"), with an access token the
   * person makes in the app ("token"), or on its own page but only for a client
   * the person registers there ("client"). */
  auth: "oauth" | "token" | "client";
  /** What to ask for, when the app doesn't say or offers more than needed. */
  scope?: string;
  /** Where to get the token or the client, and how. */
  setup?: { steps: string; link: string };
};

export const APP_CATEGORIES: AppCategory[] = ["Productivity", "Communication", "Developer", "Finance", "Files"];

const GOOGLE = {
  steps: "Google only lets in apps registered by someone. In Google Cloud, create a project, turn on this app's API and its MCP API, set up the consent screen with yourself as a test user, and create an OAuth client of type Desktop app. Then paste its ID and secret here.",
  link: "https://console.cloud.google.com/auth/clients",
};
const G = "https://www.googleapis.com/auth/";

export const APPS: App[] = [
  { id: "notion", name: "Notion", blurb: "Search and edit pages", category: "Productivity", color: "#2b2b2b", recommended: true, url: "https://mcp.notion.com/mcp", auth: "oauth" },
  { id: "todoist", name: "Todoist", blurb: "Tasks and projects", category: "Productivity", color: "#dc4c3e", recommended: true, url: "https://ai.todoist.net/mcp", auth: "oauth" },
  { id: "gmail", name: "Gmail", blurb: "Read, search and draft email", category: "Communication", color: "#e5483c", recommended: true, url: "https://gmailmcp.googleapis.com/mcp/v1", auth: "client", scope: `${G}gmail.readonly ${G}gmail.compose`, setup: GOOGLE },
  { id: "gcal", name: "Google Calendar", blurb: "See and schedule events", category: "Productivity", color: "#3b7de9", recommended: true, url: "https://calendarmcp.googleapis.com/mcp/v1", auth: "client", scope: `${G}calendar.readonly ${G}calendar.events`, setup: GOOGLE },
  { id: "gdrive", name: "Google Drive", blurb: "Find and read documents", category: "Files", color: "#1f9d55", url: "https://drivemcp.googleapis.com/mcp/v1", auth: "client", scope: `${G}drive.readonly`, setup: GOOGLE },
  { id: "zapier", name: "Zapier", blurb: "Thousands of apps, Gmail included, through your Zapier account", category: "Productivity", color: "#ff4f00", recommended: true, url: "https://mcp.zapier.com/api/v1/connect", auth: "oauth" },
  { id: "linear", name: "Linear", blurb: "Track issues and projects", category: "Developer", color: "#5e6ad2", url: "https://mcp.linear.app/mcp", auth: "oauth" },
  { id: "jira", name: "Jira and Confluence", blurb: "Tickets, sprints and pages", category: "Developer", color: "#1868db", url: "https://mcp.atlassian.com/v1/mcp", auth: "oauth" },
  {
    id: "github", name: "GitHub", blurb: "Issues, pull requests and code", category: "Developer", color: "#24292f", url: "https://api.githubcopilot.com/mcp/", auth: "token",
    setup: { steps: "Create a fine-grained personal access token with the repositories and permissions you want to give, and paste it here.", link: "https://github.com/settings/personal-access-tokens/new" },
  },
  { id: "trello", name: "Trello", blurb: "Boards, lists and cards", category: "Productivity", color: "#0c66e4", url: "https://mcp.trello.com/v1", auth: "oauth" },
  { id: "clickup", name: "ClickUp", blurb: "Tasks, docs and time", category: "Productivity", color: "#7b68ee", url: "https://mcp.clickup.com/mcp", auth: "oauth" },
  { id: "monday", name: "monday.com", blurb: "Boards and items", category: "Productivity", color: "#6161ff", url: "https://mcp.monday.com/mcp", auth: "oauth" },
  { id: "airtable", name: "Airtable", blurb: "Bases, tables and records", category: "Productivity", color: "#166ee1", url: "https://mcp.airtable.com/mcp", auth: "oauth" },
  { id: "ticktick", name: "TickTick", blurb: "Tasks and lists", category: "Productivity", color: "#4772fa", url: "https://mcp.ticktick.com", auth: "oauth" },
  { id: "calendly", name: "Calendly", blurb: "Meetings and availability", category: "Productivity", color: "#006bff", url: "https://mcp.calendly.com", auth: "oauth" },
  { id: "granola", name: "Granola", blurb: "Meeting notes", category: "Productivity", color: "#7a8b3a", url: "https://mcp.granola.ai/mcp", auth: "oauth" },
  { id: "canva", name: "Canva", blurb: "Find and make designs", category: "Productivity", color: "#00a3b4", url: "https://mcp.canva.com/mcp", auth: "oauth" },
  { id: "intercom", name: "Intercom", blurb: "Conversations and customers", category: "Communication", color: "#1f5bd8", url: "https://mcp.intercom.com/mcp", auth: "oauth" },
  { id: "dropbox", name: "Dropbox", blurb: "Browse and share files", category: "Files", color: "#0b62f5", url: "https://mcp.dropbox.com/mcp", auth: "oauth" },
  {
    id: "stripe", name: "Stripe", blurb: "Payments, customers and invoices", category: "Finance", color: "#635bff", url: "https://mcp.stripe.com", auth: "token",
    setup: { steps: "Create a restricted key with only the permissions you want to give, and paste it here. Read permissions are a good start.", link: "https://dashboard.stripe.com/apikeys" },
  },
  { id: "vercel", name: "Vercel", blurb: "Projects, deployments and logs", category: "Developer", color: "#111111", url: "https://mcp.vercel.com", auth: "oauth" },
  { id: "supabase", name: "Supabase", blurb: "Databases and projects", category: "Developer", color: "#2f9e6e", url: "https://mcp.supabase.com/mcp", auth: "oauth" },
  { id: "sentry", name: "Sentry", blurb: "Errors and issues", category: "Developer", color: "#5b3f8c", url: "https://mcp.sentry.dev/mcp", auth: "oauth" },
  { id: "webflow", name: "Webflow", blurb: "Sites and content", category: "Developer", color: "#146ef5", url: "https://mcp.webflow.com/mcp", auth: "oauth" },
];

export const appById = (id: string) => APPS.find((a) => a.id === id);
