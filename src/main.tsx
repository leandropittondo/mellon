import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/figtree/index.css";
import "@fontsource-variable/figtree/wght-italic.css";
import "katex/dist/katex.min.css";
import "./index.css";
import App from "./App";
import { initTheme } from "./lib/theme";
import { initGlobalShortcut } from "./lib/globalShortcut";
import { initMascotIdle } from "./lib/mascot";
import { isPickerWindow } from "./lib/picker";
import { Picker } from "./components/tools/Picker";
import { ComputerHud, hudText } from "./components/tools/ComputerUse";
import { Overlay, overlayName } from "./components/tools/TalkOverlay";
import { MeetingsWindow, notesParam } from "./components/meetings/MeetingsWindow";
import { RecorderPill } from "./components/meetings/RecorderPill";
import { Button } from "./components/ui/Button";
import { FirstRun } from "./components/Onboarding";
import { prefs } from "./lib/app";
import { loadChats } from "./lib/chats";
import { connections } from "./lib/connections";
import { initDesktop } from "./lib/desktop";
import { library } from "./lib/library";
import { initMeetings, meetings } from "./lib/meetings";
import { routines, runDue } from "./lib/routines";
import { finishBeforeClosing } from "./lib/runs";
import { skills } from "./lib/skills";
import { initTalk } from "./lib/talk";
import { isMainWindow, isTauri } from "./lib/tauri";
import { usage } from "./lib/usage";
import { goTo, openChat, pickBot, view } from "./lib/view";

initTheme();
const root = ReactDOM.createRoot(document.getElementById("root") as HTMLElement);
const show = (what: React.ReactNode) => root.render(<React.StrictMode>{what}</React.StrictMode>);

if (hudText) show(<ComputerHud />);
else if (overlayName === "recorder") show(<RecorderPill />);
else if (notesParam !== null) void meetings.load().then(() => show(<MeetingsWindow />), (e) => show(<LoadFailed error={e} />));
else if (overlayName) show(<Overlay />);
else if (isPickerWindow) show(<Picker />);
else void start();

async function start() {
  // The first time, the welcome guide comes before anything else starts.
  if (isTauri && isMainWindow && !prefs.get().onboarded) await new Promise<void>((done) => show(<FirstRun onDone={done} />));
  initGlobalShortcut();
  initMascotIdle();
  try {
    await Promise.all([library, routines, skills, connections, usage, meetings].map((c) => c.load()));
    await loadChats();
  } catch (e) {
    // Without the saved chats nothing may be written over them.
    show(<LoadFailed error={e} />);
    return;
  }
  pickBot(view.get().botId);
  show(<App />);
  initDesktop({
    tick: runDue,
    newChat: () => {
      openChat(view.get().botId, undefined);
      window.dispatchEvent(new Event("mellon:focus-composer"));
    },
    openChat: goTo,
  }).catch(console.error);
  initTalk().catch(console.error);
  initMeetings().catch(console.error);
  if (isTauri) finishBeforeClosing().catch(console.error);
  if (isMainWindow) runDue();
}

function LoadFailed({ error }: { error: unknown }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center" data-tauri-drag-region>
      <p className="m-0 text-x17 font-medium">Mellon couldn't open your chats</p>
      <p className="selectable m-0 max-w-[420px] text-x14 text-ink-secondary">
        They are still saved on this computer, and nothing was changed. {error instanceof Error ? error.message : String(error)}
      </p>
      <Button variant="primary" onClick={() => location.reload()}>
        Try again
      </Button>
    </div>
  );
}
