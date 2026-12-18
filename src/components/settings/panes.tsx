import {
  CheckCircleIcon,
  CopyIcon,
  PauseCircleIcon,
  PlusIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { useEffect, useState, type ReactNode } from "react";
import { prefs, ui, type Rule } from "../../lib/app";
import { apiKeyHint, deleteApiKey, type KeyProvider, saveApiKey } from "../../lib/apiKey";
import { claudeStatus, type ClaudeStatus } from "../../lib/claudeCode";
import { notify, opensAtLogin, setOpensAtLogin } from "../../lib/desktop";
import { useStore } from "../../lib/store";
import { isTauri } from "../../lib/tauri";
import { useTheme, type ThemePref } from "../../lib/theme";
import { Button } from "../ui/Button";
import { Kbd, Select, Switch, TextInput } from "../ui/Controls";
import { toast } from "../ui/Toast";
import { Card, Row, Section } from "./parts";
import { MeetingsSection } from "./MeetingsSection";
import { TalkSection } from "./TalkSection";

type Prefs = ReturnType<typeof prefs.get>;
function usePref<K extends keyof Prefs>(key: K) {
  const value = useStore(prefs, (s) => s[key]);
  return [
    value,
    (v: Prefs[K]) => prefs.set({ [key]: v } as Partial<Prefs>),
  ] as const;
}

function Toggle({ k, label }: { k: keyof Prefs; label: string }) {
  const [v, set] = usePref(k);
  return (
    <Switch
      checked={v as boolean}
      onChange={(x) => set(x as never)}
      label={label}
    />
  );
}

function Pane({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col gap-7 px-8 pt-5 pb-10">{children}</div>;
}

const VERSION = "0.1.0";

export function GeneralPane() {
  const { pref, setPref } = useTheme();
  const [accent, setAccent] = usePref("accent");
  const [sound, setSound] = usePref("notificationSound");
  const [atLogin, setAtLogin] = useState(false);
  useEffect(() => {
    opensAtLogin().then(setAtLogin, () => {});
  }, []);
  return (
    <Pane>
      <Section title="Appearance">
        <Card>
          <Row label="Theme">
            <Select
              label="Theme"
              value={pref}
              onChange={(v) => setPref(v as ThemePref)}
              options={[
                { value: "system", label: "Follow system" },
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
              ]}
            />
          </Row>
          <Row label="Accent">
            <Select
              label="Accent"
              value={accent}
              onChange={(v) => setAccent(v as Prefs["accent"])}
              options={[
                { value: "bot", label: "Bot color" },
                { value: "blue", label: "Blue" },
              ]}
            />
          </Row>
        </Card>
      </Section>
      <Section title="Input">
        <Card>
          <Row label="Send message with ⌘↩" hint="Return adds a new line">
            <Toggle k="cmdEnter" label="Send message with Command Return" />
          </Row>
          <Row label="Summon" hint="Ask a Bot from any app">
            <span className="flex h-8 items-center gap-1 rounded-full bg-secondary px-1.5">
              <Kbd>⌥</Kbd>
              <Kbd>Space</Kbd>
            </span>
            <Toggle k="summon" label="Summon keyboard shortcut" />
          </Row>
        </Card>
      </Section>
      <TalkSection />
      <MeetingsSection />
      <Section title="In the background" footer="Routines run only while Mellon is open, with or without its window.">
        <Card>
          <Row label="Keep running when the window is closed" hint="Quit with ⌘Q">
            <Toggle k="keepRunning" label="Keep running when the window is closed" />
          </Row>
          <Row label="Show in menu bar">
            <Toggle k="menuBar" label="Show in menu bar" />
          </Row>
          {isTauri && (
            <Row label="Open at login">
              <Switch
                checked={atLogin}
                label="Open at login"
                onChange={(on) => {
                  setAtLogin(on);
                  setOpensAtLogin(on).catch((e) => {
                    setAtLogin(!on);
                    toast("Couldn't change this", { type: "error", description: String(e) });
                  });
                }}
              />
            </Row>
          )}
        </Card>
      </Section>
      <Section title="Notifications">
        <Card>
          <Row label="Notify me" hint="When a reply, a question or a routine comes while you are elsewhere">
            <Button 
              onClick={async () => {
                if (!(await notify("Mellon", "Notifications look like this.")))
                  toast("Notifications are off for Mellon", { type: "error", description: "Turn them on in System Settings, under Notifications." });
              }}
            >Try it</Button>
            <Toggle k="notifications" label="Notify me" />
          </Row>
          <Row label="Sound">
            <Select
              label="Notification sound"
              value={["none", "chime", "pop"].includes(sound) ? sound : "tick"}
              onChange={setSound}
              options={[
                { value: "none", label: "None" },
                { value: "tick", label: "Tick" },
                { value: "chime", label: "Chime" },
                { value: "pop", label: "Pop" },
              ]}
            />
          </Row>
        </Card>
      </Section>
      <Section title="About">
        <Card>
          <Row label={`Mellon ${VERSION}`}>
            <Button
              onClick={() => {
                navigator.clipboard?.writeText(VERSION);
                toast("Version copied");
              }}
            >
              <CopyIcon size={13} />
              Copy version
            </Button>
          </Row>
        </Card>
      </Section>
    </Pane>
  );
}

export function BotPane() {
  return (
    <Pane>
      <ModelSection />
    </Pane>
  );
}

export function PermissionsPane() {
  const [mode, setMode] = usePref("reviewMode");
  return (
    <Pane>
      <Section title="Approvals">
        <Card>
          <Row label="Review mode" hint={MODES[mode]}>
            <Select
              label="Review mode"
              value={mode}
              onChange={(v) => setMode(v as typeof mode)}
              options={[
                { value: "auto", label: "Auto-review" },
                { value: "always", label: "Always ask" },
                { value: "never", label: "Never ask" },
              ]}
            />
          </Row>
        </Card>
      </Section>
      <Section title="Exceptions" footer="Written in your own words. Ask first wins when both fit.">
        <RuleCard
          k="askFirst"
          title="Ask first"
          example="e.g. Sending email to anyone outside my company"
          icon={<PauseCircleIcon size={18} weight="fill" className="text-warning" />}
        />
        <RuleCard
          k="neverAsk"
          title="Never ask"
          example="e.g. Adding tasks to my list"
          icon={<CheckCircleIcon size={18} weight="fill" className="text-success" />}
        />
      </Section>
      <Section title="This computer">
        <Card>
          <Row label="Use apps on this Mac" hint="Your Bots ask before they see or control an app">
            <Toggle k="computerUse" label="Use apps on this Mac" />
          </Row>
          {isTauri && (
            <Row label="macOS permissions" hint="Microphone, Accessibility, Screen recording and Notifications">
              <Button
                onClick={() => {
                  ui.set({ settingsOpen: false });
                  prefs.set({ onboarded: false, onboardStep: 2 });
                }}
              >
                Review
              </Button>
            </Row>
          )}
        </Card>
      </Section>
    </Pane>
  );
}

const MODES = {
  auto: "Each action is checked, and you are asked when it sends, deletes, pays or changes something important",
  always: "You are asked before every action in an app or on a website",
  never: "Your Bots act without asking, except for what is under Ask first",
};

function RuleCard({
  k,
  title,
  example,
  icon,
}: {
  k: "askFirst" | "neverAsk";
  title: string;
  example: string;
  icon: React.ReactNode;
}) {
  const [rules, setRules] = usePref(k);
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft?.trim())
      setRules([
        ...(rules as Rule[]),
        { id: crypto.randomUUID(), text: draft.trim() },
      ]);
    setDraft(null);
  };
  return (
    <Card>
      <div className="mx-4 flex h-12 items-center gap-2.5 border-b-[0.5px] border-border-3 text-x15">
        {icon}
        {title}
      </div>
      {(rules as Rule[]).map((r) => (
        <div
          key={r.id}
          className="group mx-4 flex h-10 items-center gap-2 border-b-[0.5px] border-border-3 text-x14"
        >
          <span className="flex-1 truncate">{r.text}</span>
          <button
            aria-label="Remove rule"
            onClick={() =>
              setRules((rules as Rule[]).filter((x) => x.id !== r.id))
            }
            className="flex size-7 items-center justify-center rounded-full text-ink-tertiary opacity-0 transition-opacity group-hover:opacity-100 hover:bg-hover hover:text-danger"
          >
            <TrashIcon size={14} />
          </button>
        </div>
      ))}
      {draft !== null ? (
        <div className="mx-3 py-2">
          <TextInput
            autoFocus
            value={draft}
            placeholder={example}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit();
              if (e.key === "Escape") setDraft(null);
            }}
          />
        </div>
      ) : (
        <button
          onClick={() => setDraft("")}
          className="flex h-11 w-full items-center gap-1.5 px-3.5 text-x14 text-ink transition-colors hover:bg-hover"
        >
          <PlusIcon size={14} />
          Add rule
        </button>
      )}
    </Card>
  );
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="pl-1 text-x13 text-ink-secondary">{label}</span>
      {children}
    </label>
  );
}

function ModelSection() {
  const [replyWith, setReplyWith] = usePref("replyWith");
  return (
    <Section title="Model">
      <Card>
        <Row label="Reply with">
          <Select
            label="Reply with"
            value={replyWith}
            onChange={(v) => setReplyWith(v as typeof replyWith)}
            options={[
              { value: "openrouter", label: "OpenRouter" },
              { value: "claude-code", label: "Your Claude plan" },
              { value: "api-key", label: "Anthropic API key" },
            ]}
          />
        </Row>
        <ReplyPanel replyWith={replyWith} />
      </Card>
    </Section>
  );
}

/** What the chosen way of replying needs: a key, or Claude Code signed in. */
export function ReplyPanel({ replyWith }: { replyWith: "openrouter" | "claude-code" | "api-key" }) {
  if (replyWith === "claude-code") return <ClaudeCodePanel />;
  if (replyWith === "openrouter")
    return (
      <ApiKeyPanel
        key="openrouter"
        provider="openrouter"
        label="OpenRouter API key"
        about={
          <>
            Your Bots reply with DeepSeek V4.1 Flash, paid with your OpenRouter credits. Get a key at{" "}
            <a className="text-accent underline" href="https://openrouter.ai/keys" target="_blank" rel="noreferrer">
              openrouter.ai/keys
            </a>
            . It is kept in your system Keychain.
          </>
        }
        placeholder="sk-or-..."
      />
    );
  return (
    <ApiKeyPanel
      key="anthropic"
      provider="anthropic"
      label="Anthropic API key"
      about={
        <>
          Your Bots reply with Claude using this key. Get one at{" "}
          <a className="text-accent underline" href="https://console.anthropic.com/settings/keys" target="_blank" rel="noreferrer">
            console.anthropic.com
          </a>
          . It is kept in your system Keychain.
        </>
      }
      placeholder="sk-ant-..."
    />
  );
}

// The key is saved in the system keychain. Settings only ever sees its last
// four characters.
function ApiKeyPanel({
  provider,
  label,
  about,
  placeholder,
}: {
  provider: KeyProvider;
  label: string;
  about: ReactNode;
  placeholder: string;
}) {
  const [hint, setHint] = useState<string | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  useEffect(() => {
    apiKeyHint(provider).then(setHint, () => setHint(null));
  }, [provider]);
  async function save() {
    const v = draft.trim();
    if (!v) return setEditing(false);
    try {
      setHint(await saveApiKey(provider, v));
      setDraft("");
      setEditing(false);
      toast("API key saved in your Keychain", { type: "success" });
    } catch (e) {
      toast("Couldn't save the key", { description: String(e) });
    }
  }
  async function remove() {
    try {
      await deleteApiKey(provider);
      setHint(null);
      toast("API key removed");
    } catch (e) {
      toast("Couldn't remove the key", { description: String(e) });
    }
  }
  const showInput = hint === null || editing;
  return (
    <div className="mx-4 flex flex-col gap-2 py-3">
      <div className="flex flex-col gap-0.5">
        <span className="text-x15">{label}</span>
        <span className="text-x13 text-ink-tertiary">{about}</span>
      </div>
      {hint === undefined ? null : showInput ? (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <TextInput
            type="password"
            autoComplete="off"
            spellCheck={false}
            autoFocus={editing}
            placeholder={placeholder}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-label={label}
          />
          <Button type="submit" variant="primary" disabled={!draft.trim()}>
            Save
          </Button>
          {editing && (
            <Button
              onClick={() => {
                setDraft("");
                setEditing(false);
              }}
            >
              Cancel
            </Button>
          )}
        </form>
      ) : (
        <div className="flex items-center gap-2">
          <div className="flex h-9 flex-1 items-center gap-2 rounded-[10px] bg-accent-soft px-3 text-x14 text-accent">
            <CheckCircleIcon size={16} />
            Saved in your Keychain, ending in {hint}
          </div>
          <Button onClick={() => setEditing(true)}>Replace</Button>
          <Button onClick={remove}>Remove</Button>
        </div>
      )}
    </div>
  );
}

// Status of the person's own Claude Code. Signing in happens in their
// terminal, on Anthropic's page; Mellon only reads whether it is ready.
function ClaudeCodePanel() {
  const [status, setStatus] = useState<ClaudeStatus | null | undefined>(undefined);
  const check = () => {
    setStatus(undefined);
    claudeStatus().then(setStatus, () => setStatus(null));
  };
  useEffect(check, []);
  const plan = status?.plan ? status.plan[0].toUpperCase() + status.plan.slice(1) : null;
  let line: React.ReactNode = "Checking Claude Code…";
  let ready = false;
  if (status === null)
    line = "Replies with your Claude plan work in the desktop app.";
  else if (status && !status.installed)
    line = (
      <>
        Claude Code isn't installed. Install it from{" "}
        <a className="text-accent underline" href="https://claude.com/claude-code" target="_blank" rel="noreferrer">
          claude.com/claude-code
        </a>
        , then check again.
      </>
    );
  else if (status && !status.loggedIn)
    line = (
      <>
        Claude Code is signed out. In Terminal, run <code className="font-mono">claude auth login</code>, then check again.
      </>
    );
  else if (status) {
    ready = true;
    line =
      status.authMethod === "claude.ai"
        ? `Claude Code is signed in${plan ? ` with your ${plan} plan` : ""}`
        : "Claude Code is signed in";
  }
  return (
    <div className="mx-4 flex flex-col gap-2 py-3">
      <span className="text-x13 text-ink-tertiary">
        Your Bots reply through Claude Code on this computer, using your own Claude sign-in. Mellon never sees it.
        Replies count toward your plan's usage limits.
      </span>
      <div className="flex items-center gap-2">
        <div
          className={`flex min-h-9 flex-1 items-center gap-2 rounded-[10px] px-3 py-1.5 text-x14 ${
            ready ? "bg-accent-soft text-accent" : "bg-secondary text-ink-secondary"
          }`}
        >
          {ready && <CheckCircleIcon size={16} className="shrink-0" />}
          <span>{line}</span>
        </div>
        <Button onClick={check}>Check again</Button>
      </div>
    </div>
  );
}
