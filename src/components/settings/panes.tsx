import {
  CheckCircleIcon,
  CopyIcon,
  CreditCardIcon,
  DesktopIcon,
  DeviceMobileIcon,
  IdentificationCardIcon,
  KeyIcon,
  MagnifyingGlassIcon,
  PauseCircleIcon,
  PlusIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { Menu } from "@base-ui/react/menu";
import { useEffect, useState } from "react";
import { prefs, type Rule, type VaultItem } from "../../lib/app";
import { apiKeyHint, deleteApiKey, type KeyProvider, saveApiKey } from "../../lib/apiKey";
import { claudeStatus, type ClaudeStatus } from "../../lib/claudeCode";
import { useStore } from "../../lib/store";
import { useTheme, type ThemePref } from "../../lib/theme";
import { Button } from "../ui/Button";
import { Kbd, Select, Switch, TextInput } from "../ui/Controls";
import { Dialog, DialogBody, DialogFooter, DialogHeader } from "../ui/Dialog";
import { toast } from "../ui/Toast";
import { Card, Row, Section } from "./parts";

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
  const [language, setLanguage] = usePref("language");
  const [mic, setMic] = usePref("microphone");
  const [sound, setSound] = usePref("notificationSound");
  const [checking, setChecking] = useState(false);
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
          <Row label="Language">
            <Select
              label="Language"
              value={language}
              onChange={setLanguage}
              options={[
                { value: "system", label: "Follow system" },
                { value: "en", label: "English" },
                { value: "pt-BR", label: "Português (Brasil)" },
                { value: "es", label: "Español" },
              ]}
            />
          </Row>
        </Card>
      </Section>
      <Section title="Input">
        <Card>
          <Row label="Check spelling while typing">
            <Toggle k="spellcheck" label="Check spelling while typing" />
          </Row>
          <Row label="Send message with ⌘↩" hint="Return adds a new line">
            <Toggle k="cmdEnter" label="Send message with Command Return" />
          </Row>
          <Row label="Microphone">
            <Select
              label="Microphone"
              value={mic}
              onChange={setMic}
              options={[
                { value: "default", label: "System default" },
                { value: "builtin", label: "MacBook Pro Microphone" },
              ]}
            />
          </Row>
        </Card>
      </Section>
      <Section title="Notifications">
        <Card>
          <Row label="Sound">
            <Select
              label="Notification sound"
              value={sound}
              onChange={(v) => {
                setSound(v);
                playPing(v);
              }}
              options={[
                { value: "none", label: "None" },
                { value: "blip", label: "Blip" },
                { value: "tick", label: "Tick" },
                { value: "double", label: "Double tick" },
                { value: "chime-a", label: "Chime A" },
                { value: "chime-b", label: "Chime B" },
              ]}
            />
          </Row>
        </Card>
      </Section>
      <Section title="Summon">
        <Card>
          <Row label="Keyboard shortcut">
            <Toggle k="summon" label="Summon keyboard shortcut" />
          </Row>
          <Row label="Shortcut keys">
            <span className="flex h-8 items-center gap-1 rounded-full bg-secondary px-1.5">
              <Kbd>⌥</Kbd>
              <Kbd>Space</Kbd>
            </span>
          </Row>
          <Row label="Open at login">
            <Toggle k="openAtLogin" label="Open at login" />
          </Row>
          <Row label="Show in menu bar">
            <Toggle k="menuBar" label="Show in menu bar" />
          </Row>
        </Card>
      </Section>
      <Section title="Updates">
        <Card>
          <Row label="Update automatically while you're away">
            <Toggle k="autoUpdate" label="Update automatically" />
          </Row>
          <Row
            label={
              <span className="group/v inline-flex items-center gap-1.5">
                Version {VERSION}
                <button
                  aria-label="Copy version"
                  onClick={() => {
                    navigator.clipboard?.writeText(VERSION);
                    toast("Version copied");
                  }}
                  className="text-ink-tertiary opacity-0 transition-opacity group-hover/v:opacity-100 hover:text-ink"
                >
                  <CopyIcon size={13} />
                </button>
              </span>
            }
            hint={checking ? "Checking…" : "You're up to date"}
          >
            <Button
              disabled={checking}
              onClick={() => {
                setChecking(true);
                setTimeout(() => setChecking(false), 1200);
              }}
            >
              Check for updates
            </Button>
          </Row>
        </Card>
      </Section>
      <Section title="Performance">
        <Card>
          <Row
            label="Use hardware acceleration"
            hint="Takes effect after a restart"
          >
            <Toggle k="hwAccel" label="Use hardware acceleration" />
          </Row>
        </Card>
      </Section>
    </Pane>
  );
}

/** Short synthesized pings; placeholders for our own sound set. */
export function playPing(kind: string) {
  if (kind === "none") return;
  const ctx = new AudioContext();
  const notes: Record<string, number[]> = {
    blip: [660],
    tick: [1320],
    double: [1320, 1320],
    "chime-a": [880, 1318],
    "chime-b": [1046, 784],
  };
  (notes[kind] ?? [880]).forEach((f, i) => {
    const t = ctx.currentTime + i * 0.09;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.01);
    g.gain.exponentialRampToValueAtTime(
      0.0001,
      t + (kind.startsWith("chime") ? 0.45 : 0.08),
    );
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.5);
  });
}

export function AccountPane() {
  return (
    <Pane>
      <Section
        title="Profile"
        action={
          <LinkButton
            onClick={() => toast("Adding accounts is not available yet")}
          >
            Add account
          </LinkButton>
        }
      >
        <Card>
          <Row
            lead={
              <span className="flex size-9 items-center justify-center rounded-full bg-secondary text-x14 text-ink-secondary">
                U
              </span>
            }
            label="You"
            hint="Personal · Local profile"
          >
            <Button onClick={() => toast("Signed out", { type: "success" })}>
              Sign out
            </Button>
          </Row>
        </Card>
      </Section>
      <Section title="Connected accounts">
        <Card>
          <Row
            label="Microsoft Teams account"
            hint="Let Team Bots recognize you in Microsoft Teams"
          >
            <span className="text-x14 text-ink-tertiary">Not linked</span>
          </Row>
          <Row
            label="Slack account"
            hint="Let Team Bots recognize you in Slack"
          >
            <span className="text-x14 text-ink-tertiary">Not linked</span>
          </Row>
        </Card>
      </Section>
    </Pane>
  );
}

function LinkButton({
  children,
  onClick,
}: {
  children: React.ReactNode;
  onClick?: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="-mr-1 rounded-full px-2 py-0.5 text-x14 text-ink transition-colors hover:bg-hover"
    >
      {children}
    </button>
  );
}

const USAGE = [0, 0.1, 0.6, 2.4];
const DAYS = [
  "Dec 9",
  "Dec 10",
  "Dec 11",
  "Dec 12",
  "Dec 13",
  "Dec 14",
  "Dec 15",
  "Dec 16",
];

export function UsagePane() {
  const [by, setBy] = useState<"source" | "bot">("source");
  return (
    <Pane>
      <Card>
        <Row label="Weekly usage" hint="Resets in 5 days">
          <div className="flex items-center gap-3">
            <div className="h-1 w-28 overflow-hidden rounded-full bg-secondary-hover">
              <div className="h-full w-[4%] rounded-full bg-ink" />
            </div>
            <span className="w-8 text-right text-x14 tabular-nums">4%</span>
          </div>
        </Row>
      </Card>
      <Section title="On-demand usage">
        <Card>
          <Row
            label="Credits"
            hint="Pay for usage past your weekly limit. Credits expire after two years."
          >
            <button className="h-8 rounded-full bg-accent px-3.5 text-x14 font-medium text-white transition-colors hover:bg-accent-hover">
              Enable
            </button>
          </Row>
        </Card>
      </Section>
      <Section title="Manage plan">
        <Card>
          <Row
            label="Current plan: Pro"
            hint="Manage plan, payment methods, and invoices in your dashboard"
          >
            <Button>Manage plan</Button>
          </Row>
        </Card>
      </Section>
      <Section title="Ownbot usage">
        <Card className="p-4">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-x22 leading-7">3%</div>
              <div className="text-x14 text-ink-secondary">
                of your weekly limit · Dec 9 – Dec 16
              </div>
            </div>
            <div className="flex rounded-full bg-secondary p-0.5 text-x14">
              {(["source", "bot"] as const).map((k) => (
                <button
                  key={k}
                  onClick={() => setBy(k)}
                  className={`h-7 rounded-full px-2.5 transition-colors ${by === k ? "bg-elevated shadow-[var(--shadow-control)]" : "text-ink-secondary hover:text-ink"}`}
                >
                  {k === "source" ? "By source" : "By Bot"}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-4 flex h-1.5 overflow-hidden rounded-full">
            <div className="h-full flex-[30] bg-accent" />
            <div className="ml-px h-full flex-[1] bg-warning" />
          </div>
          <div className="mt-3 flex gap-6 text-x13">
            <Legend
              color="bg-accent"
              label={by === "source" ? "You" : "Ownbot"}
              value="3%"
            />
            <Legend
              color="bg-warning"
              label={by === "source" ? "Routines" : "Atlas"}
              value="0.1%"
            />
          </div>
          <UsageChart />
        </Card>
      </Section>
    </Pane>
  );
}

function Legend({
  color,
  label,
  value,
}: {
  color: string;
  label: string;
  value: string;
}) {
  return (
    <div className="flex flex-col">
      <span className="flex items-center gap-1.5 text-ink-secondary">
        <span className={`size-1.5 rounded-full ${color}`} />
        {label}
      </span>
      <span className="pl-3 tabular-nums">{value}</span>
    </div>
  );
}

function UsageChart() {
  const W = 520;
  const H = 120;
  const max = 2.5;
  const x = (i: number) => 32 + (i * (W - 40)) / (DAYS.length - 1);
  const y = (v: number) => 8 + (1 - v / max) * (H - 16);
  const line = USAGE.map((v, i) => `${i ? "L" : "M"}${x(i)} ${y(v)}`).join("");
  return (
    <svg
      viewBox={`0 0 ${W} ${H + 22}`}
      className="mt-4 w-full text-ink-quaternary"
    >
      {[0, 0.5, 1, 1.5, 2, 2.5].map((t) => (
        <g key={t}>
          <line
            x1={32}
            x2={W - 8}
            y1={y(t)}
            y2={y(t)}
            stroke="var(--c-border-3)"
          />
          <text
            x={26}
            y={y(t) + 3}
            textAnchor="end"
            fontSize="9"
            fill="currentColor"
          >
            {t}%
          </text>
        </g>
      ))}
      <path
        d={`${line}L${x(USAGE.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`}
        fill="var(--c-accent)"
        opacity="0.25"
      />
      <path d={line} fill="none" stroke="var(--c-accent)" strokeWidth="1.5" />
      {DAYS.map((d, i) => (
        <text
          key={d}
          x={x(i)}
          y={H + 14}
          textAnchor="middle"
          fontSize="9"
          fill="currentColor"
        >
          {d}
        </text>
      ))}
    </svg>
  );
}

export function BotPane() {
  const [tz, setTz] = usePref("timezone");
  const [resetOpen, setResetOpen] = useState(false);
  const auto = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <Pane>
      <ModelSection />
      <Section title="Personalization">
        <Card>
          <Row label="Time zone">
            <Select
              label="Time zone"
              value={tz}
              onChange={setTz}
              options={[
                { value: "auto", label: `Auto-detect (${auto})` },
                { value: "UTC", label: "UTC" },
                { value: "America/New_York", label: "America/New_York" },
                { value: "Europe/London", label: "Europe/London" },
              ]}
            />
          </Row>
          <Row label="Import memory from another AI assistant">
            <Button onClick={() => toast("Import is not available yet")}>
              Import
            </Button>
          </Row>
        </Card>
      </Section>
      <Section title="Cloud computer">
        <Card>
          <div className="mx-4 flex flex-col gap-2 py-3">
            <div className="flex flex-col gap-0.5">
              <span className="text-x15">Update computer</span>
              <span className="text-x13 text-ink-tertiary">
                Installed apps are removed. Files and logins stay.
              </span>
            </div>
            <div className="flex h-9 items-center gap-2 rounded-[10px] bg-accent-soft px-3 text-x14 text-accent">
              <CheckCircleIcon size={16} />
              Your computer is on the latest version
            </div>
          </div>
          <Row
            label="Reset computer"
            hint="Restores your last snapshot. Recent changes may be lost."
          >
            <Button variant="danger" onClick={() => setResetOpen(true)}>
              Reset
            </Button>
          </Row>
        </Card>
      </Section>
      <Dialog open={resetOpen} onOpenChange={setResetOpen} size="sm">
        <DialogHeader title="Reset computer?" />
        <DialogBody>
          <p className="m-0 text-center text-x14 text-ink-secondary">
            This restores your last snapshot. Changes since then may be lost.
          </p>
        </DialogBody>
        <DialogFooter>
          <Button className="flex-1" onClick={() => setResetOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            className="flex-1"
            onClick={() => {
              setResetOpen(false);
              toast("Computer reset started");
            }}
          >
            Reset
          </Button>
        </DialogFooter>
      </Dialog>
    </Pane>
  );
}

export function PermissionsPane() {
  const [mode, setMode] = usePref("reviewMode");
  const [local, setLocal] = usePref("localTasks");
  return (
    <Pane>
      <Section title="Approvals">
        <Card>
          <Row
            label="Review mode"
            hint="Ownbot checks each action and asks when one needs your OK"
          >
            <Select
              label="Review mode"
              value={mode}
              onChange={setMode}
              options={[
                { value: "auto", label: "Auto-review" },
                { value: "always", label: "Always ask" },
                { value: "never", label: "Never ask" },
              ]}
            />
          </Row>
        </Card>
      </Section>
      <Section title="Exceptions">
        <RuleCard
          k="askFirst"
          title="Ask first"
          icon={
            <PauseCircleIcon size={18} weight="fill" className="text-warning" />
          }
        />
        <RuleCard
          k="neverAsk"
          title="Never ask"
          icon={
            <CheckCircleIcon size={18} weight="fill" className="text-success" />
          }
        />
      </Section>
      <Card>
        <Row
          label="App permissions"
          hint="Ownbot follows the approval settings you choose for each app's tools"
        >
          <Button>Open apps</Button>
        </Row>
      </Card>
      <Section title="This computer">
        <Card>
          <Row label="Open files and run tasks here">
            <Select
              label="Open files and run tasks here"
              value={local}
              onChange={setLocal}
              options={[
                { value: "always", label: "Always allow" },
                { value: "ask", label: "Ask each time" },
                { value: "never", label: "Never" },
              ]}
            />
          </Row>
          <Row
            label="Use apps on this Mac"
            hint="Bot asks before it sees or controls an app, and again before it sends, deletes or pays"
          >
            <Toggle k="computerUse" label="Use apps on this Mac" />
          </Row>
        </Card>
      </Section>
      <Section title="Messages">
        <Card>
          <Row
            label="Read texts"
            hint="Bot reads your chats and attachments in Messages"
          >
            <Toggle k="readTexts" label="Read texts" />
          </Row>
          <Row
            label="Send texts as you"
            hint="Bot sends texts from Messages on this Mac"
          >
            <Toggle k="sendTexts" label="Send texts as you" />
          </Row>
        </Card>
      </Section>
      <Section title="Network">
        <Card>
          <Row
            label="Route Bot's traffic through this computer"
            hint="Paused while Bot's computer sleeps"
          >
            <Toggle
              k="routeTraffic"
              label="Route traffic through this computer"
            />
          </Row>
          <Row
            label="Trusted certificates"
            hint="Bot's cloud computer and connected apps trust these after it next goes idle"
          >
            <Button>Add</Button>
          </Row>
        </Card>
      </Section>
      <Section title="Sign-in and purchases">
        <Card>
          <Row
            label="Security keys"
            hint="Bot can use a key plugged in here, like a YubiKey, after you approve each use"
          >
            <Toggle k="securityKeys" label="Security keys" />
          </Row>
          <Row
            label="Passkeys"
            hint="Confirm purchases with a passkey on this computer"
          >
            <Button variant="primary">Add passkey</Button>
          </Row>
        </Card>
      </Section>
      <Section title="Devices">
        <Card>
          <Device
            icon={<DesktopIcon size={16} />}
            name="This Mac"
            status="Computer · Online now"
            online
          />
          <Device
            icon={<DeviceMobileIcon size={16} />}
            name="iPhone"
            status="iOS · Last opened last week"
          />
        </Card>
      </Section>
      <Section
        title="Data sharing"
        footer="We may store and use your data and interactions to improve our products and models. We take measures to protect your privacy throughout the process."
      >
        <Card>
          <Row label="Improve Ownbot and more">
            <Toggle k="dataSharing" label="Improve Ownbot" />
          </Row>
        </Card>
      </Section>
    </Pane>
  );
}

function Device({
  icon,
  name,
  status,
  online,
}: {
  icon: React.ReactNode;
  name: string;
  status: string;
  online?: boolean;
}) {
  return (
    <Row
      lead={<span className="text-ink-secondary">{icon}</span>}
      label={name}
      hint={
        <span className="flex items-center gap-1.5">
          <span
            className={`size-1.5 rounded-full ${online ? "bg-success" : "bg-ink-quaternary"}`}
          />
          {status}
        </span>
      }
    />
  );
}

function RuleCard({
  k,
  title,
  icon,
}: {
  k: "askFirst" | "neverAsk";
  title: string;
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
            placeholder="e.g. Sending email to anyone outside my company"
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

const VAULT_TABS = [
  { id: "all", label: "All" },
  { id: "login", label: "Logins" },
  { id: "payment", label: "Payments" },
  { id: "contact", label: "Contact info" },
] as const;

export function VaultPane() {
  const [items, setItems] = usePref("vault");
  const [tab, setTab] = useState<(typeof VAULT_TABS)[number]["id"]>("all");
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState<VaultItem["kind"] | null>(null);
  const list = (items as VaultItem[]).filter(
    (i) =>
      (tab === "all" || i.kind === tab) &&
      (i.title + i.subtitle).toLowerCase().includes(q.toLowerCase()),
  );
  const count = (k: string) =>
    (items as VaultItem[]).filter((i) => k === "all" || i.kind === k).length;
  return (
    <div className="flex min-h-[460px] flex-col px-8 pt-5 pb-8">
      <div className="flex items-center gap-1">
        {VAULT_TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            data-active={tab === t.id || undefined}
            className="flex h-7 items-center gap-1.5 rounded-full px-2.5 text-x14 text-ink transition-colors hover:bg-hover data-[active]:bg-active"
          >
            {t.label}
            <span className="text-ink-tertiary tabular-nums">
              {count(t.id)}
            </span>
          </button>
        ))}
        <label className="ml-auto flex h-8 w-[140px] items-center gap-1.5 rounded-full bg-secondary px-2.5 text-x14 transition-colors focus-within:bg-secondary-hover">
          <MagnifyingGlassIcon
            size={14}
            className="shrink-0 text-ink-tertiary"
          />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search Vault"
            className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-ink-tertiary"
          />
        </label>
        <Menu.Root>
          <Menu.Trigger className="ml-2 inline-flex h-8 items-center gap-1 rounded-full bg-ink px-3.5 text-x14 font-medium text-on-ink transition-colors hover:bg-ink-hover">
            Add item
            <svg
              width="10"
              height="10"
              viewBox="0 0 10 10"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
            >
              <path
                d="M2.5 4l2.5 2.5L7.5 4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner
              side="bottom"
              align="end"
              sideOffset={4}
              className="z-[70]"
            >
              <Menu.Popup className="popover flex w-[180px] flex-col gap-0.5 rounded-[16px] bg-elevated p-1.5 text-x14 shadow-[var(--shadow-popover)] outline-none">
                {(
                  [
                    ["login", "Login", <KeyIcon key="k" />],
                    ["payment", "Card", <CreditCardIcon key="c" />],
                    [
                      "contact",
                      "Contact info",
                      <IdentificationCardIcon key="i" />,
                    ],
                  ] as const
                ).map(([k, label, icon]) => (
                  <Menu.Item
                    key={k}
                    onClick={() => setAdding(k)}
                    className="flex h-8 items-center gap-1.5 rounded-[10px] px-2.5 outline-none data-[highlighted]:bg-hover [&_svg]:size-3.5 [&_svg]:text-icon-secondary"
                  >
                    {icon}
                    {label}
                  </Menu.Item>
                ))}
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </div>
      {list.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-0.5 text-center">
          <span className="text-x15">
            {q ? "No matches" : "Nothing saved yet"}
          </span>
          <span className="text-x14 text-ink-secondary">
            {q
              ? "Try a different search"
              : "Add a login, card, or contact info with Add item"}
          </span>
        </div>
      ) : (
        <Card className="mt-5">
          {list.map((i) => (
            <Row
              key={i.id}
              lead={
                <span className="flex size-8 items-center justify-center rounded-lg bg-secondary text-ink-secondary">
                  {i.kind === "login" ? (
                    <KeyIcon size={16} />
                  ) : i.kind === "payment" ? (
                    <CreditCardIcon size={16} />
                  ) : (
                    <IdentificationCardIcon size={16} />
                  )}
                </span>
              }
              label={i.title}
              hint={i.subtitle}
            >
              <button
                aria-label="Delete item"
                onClick={() =>
                  setItems((items as VaultItem[]).filter((x) => x.id !== i.id))
                }
                className="flex size-8 items-center justify-center rounded-full text-ink-tertiary transition-colors hover:bg-hover hover:text-danger"
              >
                <TrashIcon size={15} />
              </button>
            </Row>
          ))}
        </Card>
      )}
      <VaultItemDialog
        kind={adding}
        onClose={() => setAdding(null)}
        onSave={(item) => {
          setItems([...(items as VaultItem[]), item]);
          toast("Saved to Vault", { type: "success" });
        }}
      />
    </div>
  );
}

// Stores only labels for the demo; real secrets belong in the OS keychain.
function VaultItemDialog({
  kind,
  onClose,
  onSave,
}: {
  kind: VaultItem["kind"] | null;
  onClose: () => void;
  onSave: (i: VaultItem) => void;
}) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const labels = {
    login: ["Website", "Username"],
    payment: ["Name on card", "Nickname"],
    contact: ["Full name", "Email"],
  } as const;
  const titles = {
    login: "New login",
    payment: "New card",
    contact: "New contact info",
  } as const;
  const close = () => {
    setA("");
    setB("");
    onClose();
  };
  return (
    <Dialog open={kind !== null} onOpenChange={(o) => !o && close()}>
      {kind && (
        <>
          <DialogHeader title={titles[kind]} />
          <DialogBody className="flex flex-col gap-3">
            <Field label={labels[kind][0]}>
              <TextInput
                autoFocus
                value={a}
                onChange={(e) => setA(e.target.value)}
              />
            </Field>
            <Field label={labels[kind][1]}>
              <TextInput value={b} onChange={(e) => setB(e.target.value)} />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button className="flex-1" onClick={close}>
              Cancel
            </Button>
            <Button
              variant="primary"
              className="flex-1"
              disabled={!a.trim()}
              onClick={() => {
                onSave({
                  id: crypto.randomUUID(),
                  kind,
                  title: a.trim(),
                  subtitle: b.trim(),
                });
                close();
              }}
            >
              Save
            </Button>
          </DialogFooter>
        </>
      )}
    </Dialog>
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
        {replyWith === "claude-code" ? (
          <ClaudeCodePanel />
        ) : replyWith === "openrouter" ? (
          <ApiKeyPanel
            key="openrouter"
            provider="openrouter"
            label="OpenRouter API key"
            about="Your Bots reply with DeepSeek V4.1 Flash, paid with your OpenRouter credits. The key is kept in your system Keychain."
            placeholder="sk-or-..."
          />
        ) : (
          <ApiKeyPanel
            key="anthropic"
            provider="anthropic"
            label="Anthropic API key"
            about="Your Bots reply with Claude using this key. It is kept in your system Keychain."
            placeholder="sk-ant-..."
          />
        )}
      </Card>
    </Section>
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
  about: string;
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
// terminal, on Anthropic's page; Ownbot only reads whether it is ready.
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
        Your Bots reply through Claude Code on this computer, using your own Claude sign-in. Ownbot never sees it.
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
