import { prefs } from "../../lib/app";
import { useStore } from "../../lib/store";
import { LANGUAGES } from "../meetings/MeetingsWindow";
import { Kbd, Select, Switch } from "../ui/Controls";
import { Card, Row, Section } from "./parts";

/** Writing meetings down. */
export function MeetingsSection() {
  const { meetingShortcut, meetingLanguage } = useStore(prefs, (s) => s);
  return (
    <Section title="Meetings" footer="Meetings become text on this Mac, and no audio is kept. Your sound devices stay as they are. Needs macOS 26 or later.">
      <Card>
        <Row label="Record a meeting" hint="Starts and stops from any app">
          <span className="flex h-8 items-center gap-1 rounded-full bg-secondary px-1.5">
            <Kbd>⌥</Kbd>
            <Kbd>M</Kbd>
          </span>
          <Switch checked={meetingShortcut} onChange={(v) => prefs.set({ meetingShortcut: v })} label="Record a meeting keyboard shortcut" />
        </Row>
        <Row label="Language of the meetings">
          <Select label="Language of the meetings" value={meetingLanguage} onChange={(v) => prefs.set({ meetingLanguage: v })} options={LANGUAGES} />
        </Row>
      </Card>
    </Section>
  );
}
