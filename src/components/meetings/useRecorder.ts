import { useEffect, useRef, useState } from "react";
import { askRecorder, type Heard, IDLE, type Recorder } from "../../lib/meetings";

/** Follows the recorder, which runs in the main window. */
export function useRecorder(on: { heard?: (h: Heard) => void; show?: (id: string | null) => void } = {}) {
  const [state, setState] = useState<Recorder>(IDLE);
  const ref = useRef(on);
  ref.current = on;
  useEffect(() => {
    let off: (() => void)[] = [];
    let gone = false;
    void import("@tauri-apps/api/event").then(async ({ listen }) => {
      off = await Promise.all([
        listen<Recorder>("meeting:state", (e) => setState(e.payload)),
        listen<Heard>("meeting:heard", (e) => ref.current.heard?.(e.payload)),
        listen<string | null>("meeting:show", (e) => ref.current.show?.(e.payload)),
      ]);
      if (gone) off.forEach((f) => f());
      else askRecorder({ do: "hello" });
    });
    return () => {
      gone = true;
      off.forEach((f) => f());
    };
  }, []);
  return state;
}
