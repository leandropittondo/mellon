import { FilePlusIcon } from "@phosphor-icons/react";
import { useRef, useState, type ReactNode } from "react";
import { useMascotWhile } from "../../lib/mascot";

// Whole-chat drop target; files are handed to the composer via a window event.
export function DropZone({
  botId,
  botName,
  children,
}: {
  botId: string;
  botName: string;
  children: ReactNode;
}) {
  const [over, setOver] = useState(false);
  useMascotWhile(botId, "uploading", over);
  const depth = useRef(0);
  const hasFiles = (e: React.DragEvent) =>
    Array.from(e.dataTransfer.types).includes("Files");
  return (
    <div
      className="relative min-w-0 flex-1"
      onDragEnter={(e) => {
        if (!hasFiles(e)) return;
        depth.current++;
        setOver(true);
      }}
      onDragOver={(e) => hasFiles(e) && e.preventDefault()}
      onDragLeave={() => {
        depth.current = Math.max(0, depth.current - 1);
        if (!depth.current) setOver(false);
      }}
      onDrop={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        depth.current = 0;
        setOver(false);
        window.dispatchEvent(
          new CustomEvent("semibot:files", {
            detail: Array.from(e.dataTransfer.files),
          }),
        );
      }}
    >
      {children}
      <div
        className="drop-overlay pointer-events-none absolute inset-2 z-30 flex flex-col items-center justify-center gap-2 rounded-[20px] border-[1.5px] border-dashed border-accent bg-pane/85 backdrop-blur-sm"
        style={{ opacity: over ? 1 : 0 }}
      >
        <span
          className={`flex size-12 items-center justify-center rounded-2xl bg-accent-soft text-accent ${over ? "chip-pop" : ""}`}
        >
          <FilePlusIcon size={24} />
        </span>
        <span className="text-x15 font-medium text-ink">
          Drop files to add to chat
        </span>
        <span className="text-x13 text-ink-tertiary">
          {botName} can read images, PDFs and text files
        </span>
      </div>
    </div>
  );
}
