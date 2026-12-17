import { prefs } from "../../lib/app";
import { useStore } from "../../lib/store";
import { talkAccess } from "../../lib/talk";
import { isTauri } from "../../lib/tauri";
import { Kbd, Select, Switch } from "../ui/Controls";
import { toast } from "../ui/Toast";
import { Card, Row, Section } from "./parts";

const MODES = {
  do: "It uses the app in the background and asks before it sends, deletes or pays",
  show: "It explains and points at the screen, and never clicks or types",
  rehearse: "It shows where it would act, and does nothing",
};

/** Talking to a Bot from any app. */
export function TalkSection() {
  const { talk, talkMode, talkLanguage, talkAloud, replyWith } = useStore(prefs, (s) => s);
  const service = replyWith === "openrouter" ? "DeepSeek, through OpenRouter" : "Claude";

  async function turn(on: boolean) {
    prefs.set({ talk: on });
    if (!on) return;
    if (!isTauri) return void toast("Talking works in the Mellon desktop app only");
    const off = await talkAccess().catch(String);
    if (off) toast("One more step", { type: "error", description: off });
  }

  return (
    <Section
      title="Talk from any app"
      footer={`When you ask for something, the windows of the app it works in go to ${service}. Your voice becomes text on this Mac when macOS supports the language offline; otherwise Apple does it.`}
    >
      <Card>
        <Row label="Hold to talk" hint="Hold the keys, say what you need, let go. Esc stops it">
          <span className="flex h-8 items-center gap-1 rounded-full bg-secondary px-1.5">
            <Kbd>⌃</Kbd>
            <Kbd>Space</Kbd>
          </span>
          <Switch checked={talk} onChange={turn} label="Hold to talk" />
        </Row>
        <Row label="What the Bot does" hint={MODES[talkMode]}>
          <Select
            label="What the Bot does"
            value={talkMode}
            onChange={(v) => prefs.set({ talkMode: v as typeof talkMode })}
            options={[
              { value: "do", label: "Does it" },
              { value: "show", label: "Shows me how" },
              { value: "rehearse", label: "Rehearses" },
            ]}
          />
        </Row>
        <Row label="Language you speak">
          <Select
            label="Language you speak"
            value={talkLanguage}
            onChange={(v) => prefs.set({ talkLanguage: v })}
            options={[
              { value: "auto", label: "Same as your chats" },
              { value: "en-US", label: "English" },
              { value: "pt-BR", label: "Português" },
              { value: "es-ES", label: "Español" },
            ]}
          />
        </Row>
        <Row label="Read the answer aloud">
          <Switch checked={talkAloud} onChange={(v) => prefs.set({ talkAloud: v })} label="Read the answer aloud" />
        </Row>
      </Card>
    </Section>
  );
}
