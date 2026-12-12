import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Bot } from "../../lib/bots";
import { BotAvatar } from "../BotAvatar";

/**
 * A card that grows out of the header identity pill. Mount it inside the
 * header (a size container) and toggle `open`; it stays mounted through the
 * closing animation and hides the pill while shown.
 */
export function IslandCard({
  open,
  bot,
  subtitle,
  trailing,
  children,
  onClosed,
}: {
  open: boolean;
  bot: Bot;
  subtitle?: ReactNode;
  trailing?: ReactNode;
  children?: ReactNode;
  onClosed?: () => void;
}) {
  const [mounted, setMounted] = useState(open);
  const ref = useRef<HTMLDivElement>(null);
  if (open && !mounted) setMounted(true);

  useLayoutEffect(() => {
    const el = ref.current;
    const pill = document.querySelector<HTMLElement>("[data-chat-identity-pill]");
    if (!el || !pill) return;
    if (open) {
      el.style.setProperty("--island-from-w", `${pill.getBoundingClientRect().width}px`);
      el.style.setProperty("--island-card-w", `${el.getBoundingClientRect().width}px`);
    }
    pill.style.visibility = mounted ? "hidden" : "";
    return () => {
      pill.style.visibility = "";
    };
  }, [open, mounted]);

  if (!mounted) return null;
  return (
    <div
      ref={ref}
      data-state={open ? "open" : "closing"}
      onAnimationEnd={(e) => {
        if (!open && e.target === ref.current?.querySelector(".island-surface")) {
          setMounted(false);
          onClosed?.();
        }
      }}
      className="island-card pointer-events-auto absolute top-2.5 left-1/2 z-20 w-[min(max(calc(var(--island-from-w,0px)+10px),360px),calc(100cqi-16px))] -translate-x-1/2"
    >
      <div data-anim className="island-shadow absolute inset-0" />
      <div data-anim className="island-surface relative bg-elevated">
        <div data-anim className="island-identity flex items-center gap-3 pt-2 pr-3 pl-3.5">
          <span data-anim className="island-avatar relative flex size-9 shrink-0">
            <BotAvatar bot={bot} size={36} follow="always" />
            <span data-anim aria-hidden className="island-pillname absolute inset-y-0 left-8 flex items-center text-x15 whitespace-nowrap text-ink">
              {bot.name}
            </span>
          </span>
          <div data-anim className="island-reveal min-w-0 flex-1 py-1">
            <p className="m-0 truncate text-x15 leading-5 font-medium text-ink">{bot.name}</p>
            {subtitle && <p className="m-0 truncate text-x13 leading-[18px] text-ink-secondary">{subtitle}</p>}
          </div>
          {trailing && (
            <div data-anim className="island-reveal flex shrink-0 items-center gap-1.5">
              {trailing}
            </div>
          )}
        </div>
        <div data-anim className="island-reveal px-3.5 pt-2 pb-3.5">
          {children}
        </div>
      </div>
    </div>
  );
}
