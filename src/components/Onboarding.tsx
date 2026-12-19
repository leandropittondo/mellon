import { Dialog as Base } from "@base-ui/react/dialog";
import {
  ArrowClockwiseIcon,
  CaretLeftIcon,
  BellIcon,
  ChatCircleIcon,
  CheckCircleIcon,
  CursorClickIcon,
  KeyIcon,
  MicrophoneIcon,
  MonitorIcon,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { prefs } from "../lib/app";
import { avatarTone, bots } from "../lib/bots";
import { opensAtLogin, setOpensAtLogin } from "../lib/desktop";
import type { MascotState } from "../lib/mascot";
import { useStore } from "../lib/store";
import { call, isTauri } from "../lib/tauri";
import { AvatarShape } from "./BotAvatar";
import { ReplyPanel } from "./settings/panes";
import { Card, Row } from "./settings/parts";
import { Button } from "./ui/Button";
import { Kbd, Switch } from "./ui/Controls";
import { Dialog } from "./ui/Dialog";
import { ToastProvider } from "./ui/Toast";

// The first time Mellon opens: what it does, the AI the Bots use, then each macOS
// permission explained before macOS asks for it, so no system prompt comes as a
// surprise. On the first launch it fills the window and Mellon starts after it;
// later it opens over the app from Settings, Permissions. Its step is saved,
// because turning on Screen Recording needs Mellon to reopen.

type State = "granted" | "ask" | "denied";
type Which = "notifications" | "voice" | "accessibility" | "screen";
type Access = Record<Which, State>;
type ReplyWith = ReturnType<typeof prefs.get>["replyWith"];

const ASKS: { id: Which; icon: ReactNode; title: string; why: string }[] = [
  {
    id: "notifications",
    icon: <BellIcon size={20} />,
    title: "Notifications",
    why: "To tell you when a Bot finishes or needs an answer while you are in another app.",
  },
  {
    id: "voice",
    icon: <MicrophoneIcon size={20} />,
    title: "Microphone and speech",
    why: "To talk to your Bots and write down meetings. Mellon only listens while you hold the keys, dictate or record.",
  },
  {
    id: "accessibility",
    icon: <CursorClickIcon size={20} />,
    title: "Accessibility",
    why: "So Bots can click and type in other apps for you. They never touch passwords or System Settings.",
  },
  {
    id: "screen",
    icon: <MonitorIcon size={20} />,
    title: "Screen recording",
    why: "So a Bot can see the app it works in. It only looks when you ask it to do something, and the picture goes to the AI that replies.",
  },
];

const MELLON = bots[0];

/** Reopened from Settings, Permissions, over the app. */
export function Onboarding() {
  const onboarded = useStore(prefs, (s) => s.onboarded);
  if (!isTauri) return null;
  return (
    <Dialog open={!onboarded} onOpenChange={(o) => !o && finish()} size="lg">
      <Base.Title className="sr-only">Welcome to Mellon</Base.Title>
      <Guide onDone={finish} />
    </Dialog>
  );
}

/** The first launch: the guide fills the window, and Mellon starts after it. */
export function FirstRun({ onDone }: { onDone: () => void }) {
  const end = () => {
    finish();
    onDone();
  };
  return (
    <ToastProvider>
      <div className="flex h-full flex-col bg-pane">
        <div data-tauri-drag-region className="h-11 shrink-0" />
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-6 pb-11">
          <div className="relative w-full max-w-[600px]">
            <Guide onDone={end} />
          </div>
        </div>
      </div>
    </ToastProvider>
  );
}

const finish = () => prefs.set({ onboarded: true, onboardStep: 0 });

function Guide({ onDone }: { onDone: () => void }) {
  const step = useStore(prefs, (s) => s.onboardStep);
  const go = (n: number) => prefs.set({ onboardStep: n });
  return (
    <>
      {step > 0 && (
        <button
          aria-label="Back"
          onClick={() => go(step - 1)}
          className="absolute top-3 left-3 z-10 flex size-8 items-center justify-center rounded-full text-ink-tertiary transition-colors duration-[120ms] outline-none hover:bg-hover hover:text-ink"
        >
          <CaretLeftIcon size={16} />
        </button>
      )}
      <div className="flex justify-center gap-1.5 pt-5">
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={`h-1.5 rounded-full transition-all duration-300 ${i === step ? "w-5 bg-ink" : "w-1.5 bg-active"}`}
          />
        ))}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -16 }}
          transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
          className="flex min-h-0 flex-col"
        >
          {step === 0 && <Welcome onNext={() => go(1)} />}
          {step === 1 && <Replies onNext={() => go(2)} />}
          {step === 2 && <Permissions onNext={() => go(3)} />}
          {step >= 3 && <Ready onDone={onDone} />}
        </motion.div>
      </AnimatePresence>
    </>
  );
}

function Face({ state }: { state: MascotState }) {
  return (
    <motion.div
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 260, damping: 18 }}
      className="flex justify-center"
    >
      <AvatarShape shape={MELLON.shape ?? 0} color={avatarTone(MELLON.accent)} size={84} follow="always" state={state} />
    </motion.div>
  );
}

function Welcome({ onNext }: { onNext: () => void }) {
  const points: [ReactNode, string][] = [
    [<ChatCircleIcon size={18} />, "Create Bots for your work. Each one remembers you and what it learns."],
    [<MicrophoneIcon size={18} />, "Hold ⌃Space in any app and say what you need."],
    [<CursorClickIcon size={18} />, "Watch a Bot do it on your Mac. Press Esc to stop it any time."],
  ];
  return (
    <div className="flex flex-col gap-5 px-8 pt-6 pb-7">
      <Face state="finished" />
      <div className="flex flex-col items-center gap-1.5 text-center">
        <h2 className="m-0 text-x22 font-semibold tracking-tight">Welcome to Mellon</h2>
        <p className="m-0 text-x15 text-ink-secondary">AI teammates that work in your apps.</p>
      </div>
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {points.map(([icon, text]) => (
          <li key={text} className="flex items-center gap-3 text-x14 text-ink">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-ink-secondary">{icon}</span>
            {text}
          </li>
        ))}
      </ul>
      <p className="m-0 text-x13 text-ink-tertiary">
        First, pick the AI your Bots use. Then, to work in other apps, Mellon needs your OK for a few things in macOS. Each one is explained before macOS asks, so nothing comes as a surprise.
      </p>
      <Button variant="primary" size="lg" onClick={onNext} className="self-center px-6">
        Let's set it up
      </Button>
    </div>
  );
}

const REPLIES: { id: ReplyWith; title: string; about: string }[] = [
  { id: "openrouter", title: "OpenRouter", about: "Fast and low cost. Pay as you go with your OpenRouter credits." },
  { id: "claude-code", title: "Your Claude plan", about: "Claude through Claude Code, with your Pro or Max plan." },
  { id: "api-key", title: "Anthropic API key", about: "Claude, paid per use with your own key." },
];

function Replies({ onNext }: { onNext: () => void }) {
  const replyWith = useStore(prefs, (s) => s.replyWith);
  return (
    <div className="flex min-h-0 flex-col gap-4 pt-5 pb-6">
      <div className="flex flex-col items-center gap-1 px-8 text-center">
        <h2 className="m-0 text-x22 font-semibold tracking-tight">Pick the AI for your Bots</h2>
        <p className="m-0 text-x14 text-ink-secondary">Your Bots use it to think and reply. You can switch any time in Settings.</p>
      </div>
      <div className="flex min-h-0 flex-col gap-3 overflow-y-auto px-4">
        <div role="radiogroup" aria-label="Reply with" className="grid grid-cols-3 gap-2">
          {REPLIES.map((r) => {
            const on = r.id === replyWith;
            return (
              <button
                key={r.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => prefs.set({ replyWith: r.id })}
                className={`flex flex-col gap-1 rounded-[14px] px-3.5 py-3 text-left transition-colors duration-[120ms] outline-none ${
                  on ? "bg-accent-soft shadow-[inset_0_0_0_1.5px_var(--c-accent)]" : "bg-secondary hover:bg-secondary-hover"
                }`}
              >
                <span className={`text-x14 font-medium ${on ? "text-accent" : "text-ink"}`}>{r.title}</span>
                <span className="text-x13 leading-[18px] text-ink-tertiary">{r.about}</span>
              </button>
            );
          })}
        </div>
        <Card>
          <ReplyPanel replyWith={replyWith} />
        </Card>
        <p className="m-0 flex gap-2 px-1 text-x13 text-ink-tertiary">
          <KeyIcon size={16} className="mt-px shrink-0" />
          macOS may ask for your Mac password when you save a key, or when a Bot first uses it. Choose Always Allow, and it won't ask again.
        </p>
      </div>
      <div className="flex justify-end px-6">
        <Button variant="primary" size="lg" onClick={onNext} className="px-6">
          Continue
        </Button>
      </div>
    </div>
  );
}

function usePermissions() {
  const [access, setAccess] = useState<Access | null>(null);
  useEffect(() => {
    let live = true;
    const read = () =>
      call<Access>("permissions")
        .then((a) => live && setAccess(a))
        .catch(() => {});
    read();
    // Comes back from System Settings with the change already made.
    const timer = setInterval(read, 1500);
    window.addEventListener("focus", read);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", read);
    };
  }, []);
  return access;
}

function Permissions({ onNext }: { onNext: () => void }) {
  const access = usePermissions();
  const [asked, setAsked] = useState<Set<Which>>(new Set());
  const [busy, setBusy] = useState<Which | null>(null);
  const allowed = access ? ASKS.filter((a) => access[a.id] === "granted").length : 0;

  const ask = async (id: Which) => {
    setBusy(id);
    try {
      await call("permission_ask", { which: id });
    } finally {
      setBusy(null);
      setAsked((s) => new Set(s).add(id));
    }
  };
  const settings = (id: Which) => call("permission_settings", { which: id }).catch(() => {});

  return (
    <div className="flex min-h-0 flex-col gap-4 pt-5 pb-6">
      <div className="flex flex-col items-center gap-1 px-8 text-center">
        <h2 className="m-0 text-x22 font-semibold tracking-tight">A few things to allow</h2>
        <p className="m-0 text-x14 text-ink-secondary">
          Each one is up to you, and you can change it later in System Settings.
        </p>
      </div>
      <div className="min-h-0 overflow-y-auto px-4">
        <Card>
          {ASKS.map((a) => {
            const state = access?.[a.id];
            // macOS shows its prompt only once; after that, the switch is in System Settings.
            const toSettings = state === "denied" || (asked.has(a.id) && state !== "granted");
            return (
              <Row
                key={a.id}
                label={a.title}
                hint={a.why}
                lead={<span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-ink">{a.icon}</span>}
              >
                {state === "granted" ? (
                  <span className="flex items-center gap-1 text-x14 text-success">
                    <CheckCircleIcon size={18} weight="fill" />
                    Allowed
                  </span>
                ) : toSettings ? (
                  <Button onClick={() => settings(a.id)}>Open Settings</Button>
                ) : (
                  <Button variant="primary" disabled={!access || busy !== null} onClick={() => ask(a.id)}>
                    Allow
                  </Button>
                )}
              </Row>
            );
          })}
        </Card>
        {asked.has("screen") && access?.screen !== "granted" && (
          <div className="mt-3 flex items-center gap-3 rounded-[12px] bg-secondary px-4 py-3">
            <span className="flex-1 text-x13 text-ink-secondary">
              Turned on Screen recording? macOS applies it after Mellon reopens. You'll come back right here.
            </span>
            <Button onClick={() => call("relaunch").catch(() => {})}>
              <ArrowClockwiseIcon size={14} />
              Reopen Mellon
            </Button>
          </div>
        )}
      </div>
      <div className="flex items-center justify-between px-6">
        <span className="text-x13 text-ink-tertiary">{access ? `${allowed} of ${ASKS.length} allowed` : ""}</span>
        <Button variant="primary" size="lg" onClick={onNext} className="px-6">
          {allowed === ASKS.length ? "Continue" : "Continue for now"}
        </Button>
      </div>
    </div>
  );
}

function Ready({ onDone }: { onDone: () => void }) {
  const talk = useStore(prefs, (s) => s.talk);
  const [atLogin, setAtLogin] = useState(false);
  useEffect(() => {
    opensAtLogin().then(setAtLogin, () => {});
  }, []);
  return (
    <div className="flex flex-col gap-5 px-8 pt-6 pb-7">
      <Face state="finished" />
      <div className="flex flex-col items-center gap-1.5 text-center">
        <h2 className="m-0 text-x22 font-semibold tracking-tight">You're all set</h2>
        <p className="m-0 text-x15 text-ink-secondary">Two last choices. Both can change in Settings.</p>
      </div>
      <Card>
        <Row
          label="Talk from any app"
          hint={
            <>
              Hold <Kbd>⌃</Kbd> <Kbd>Space</Kbd>, say what to do, let go.
            </>
          }
        >
          <Switch checked={talk} label="Talk from any app" onChange={(on) => prefs.set({ talk: on })} />
        </Row>
        <Row label="Open when the Mac starts" hint="So your Bots are ready, and routines run on time">
          <Switch
            checked={atLogin}
            label="Open when the Mac starts"
            onChange={(on) => {
              setAtLogin(on);
              setOpensAtLogin(on).catch(() => setAtLogin(!on));
            }}
          />
        </Row>
      </Card>
      <Button variant="primary" size="lg" onClick={onDone} className="self-center px-6">
        Start using Mellon
      </Button>
    </div>
  );
}
