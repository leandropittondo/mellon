export type AppCategory = "Productivity" | "Communication" | "Developer" | "Finance" | "Files";

export type App = {
  id: string;
  name: string;
  blurb: string;
  category: AppCategory;
  /** Tile color; apps are drawn as monogram tiles, not brand logos. */
  color: string;
  local?: boolean;
  recommended?: boolean;
};

export const APP_CATEGORIES: AppCategory[] = ["Productivity", "Communication", "Developer", "Finance", "Files"];

export const APPS: App[] = [
  { id: "gmail", name: "Gmail", blurb: "Read, search and draft email", category: "Communication", color: "#e5483c", recommended: true },
  { id: "gcal", name: "Google Calendar", blurb: "See and schedule events", category: "Productivity", color: "#3b7de9", recommended: true },
  { id: "slack", name: "Slack", blurb: "Read channels and send messages", category: "Communication", color: "#5b2d6e", recommended: true },
  { id: "notion", name: "Notion", blurb: "Search and edit pages", category: "Productivity", color: "#2b2b2b", recommended: true },
  { id: "github", name: "GitHub", blurb: "Issues, pull requests and code", category: "Developer", color: "#24292f" },
  { id: "linear", name: "Linear", blurb: "Track issues and projects", category: "Developer", color: "#5e6ad2" },
  { id: "gdrive", name: "Google Drive", blurb: "Find and read documents", category: "Files", color: "#1f9d55" },
  { id: "dropbox", name: "Dropbox", blurb: "Browse and share files", category: "Files", color: "#0b62f5" },
  { id: "outlook", name: "Outlook", blurb: "Mail and calendar", category: "Communication", color: "#0f6cbd" },
  { id: "teams", name: "Microsoft Teams", blurb: "Chats and meetings", category: "Communication", color: "#5059c9" },
  { id: "stripe", name: "Stripe", blurb: "Payments, customers and invoices", category: "Finance", color: "#635bff" },
  { id: "quickbooks", name: "QuickBooks", blurb: "Bookkeeping and reports", category: "Finance", color: "#2ca01c" },
  { id: "jira", name: "Jira", blurb: "Tickets and sprints", category: "Developer", color: "#1868db" },
  { id: "figma", name: "Figma", blurb: "Read files and comments", category: "Productivity", color: "#a259ff" },
  { id: "messages", name: "Messages", blurb: "Read and send texts from this Mac", category: "Communication", color: "#34c759", local: true },
  { id: "calendar", name: "Calendar", blurb: "Events on this Mac", category: "Productivity", color: "#ff3b30", local: true },
  { id: "reminders", name: "Reminders", blurb: "Lists and due dates", category: "Productivity", color: "#ff9500", local: true },
  { id: "notes", name: "Notes", blurb: "Search and write notes", category: "Productivity", color: "#e6b800", local: true },
  { id: "files", name: "Files", blurb: "Folders you choose on this Mac", category: "Files", color: "#1e90ff", local: true },
];

export const appById = (id: string) => APPS.find((a) => a.id === id);
