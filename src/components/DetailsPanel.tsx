import { useState } from "react";
import { motion } from "motion/react";
import { Tabs } from "@base-ui/react/tabs";
import {
  CalendarBlankIcon,
  CaretDownIcon,
  ClockIcon,
  GearSixIcon,
  XIcon,
} from "@phosphor-icons/react";
import type { Attachment, Bot } from "../lib/bots";
import { spring } from "../lib/motion";
import { ui } from "../lib/app";
import { BotAvatar } from "./BotAvatar";
import { Library } from "./Library";

// Geometry: a 320px docked pane on the chrome background with a
// 0.5px leading border. Its width animates over 0.3s while the content keeps a
// fixed width, so nothing reflows as it opens.
export const PANEL_WIDTH = 320;
const PANE_EASE = [0.2, 0, 0, 1] as const;

export function DetailsPanel({
  bot,
  onOpenFile,
  onClose,
}: {
  bot: Bot;
  onOpenFile: (a: Attachment) => void;
  onClose: () => void;
}) {
  return (
    <motion.aside
      initial={{ width: 0 }}
      animate={{ width: PANEL_WIDTH }}
      exit={{ width: 0 }}
      transition={{ duration: 0.3, ease: PANE_EASE }}
      className="relative h-full shrink-0 overflow-hidden"
    >
      <div
        className="absolute inset-y-0 left-0 flex flex-col border-l-[0.5px] border-border-3 bg-chrome-pane"
        style={{ width: PANEL_WIDTH }}
      >
        <div className="absolute inset-x-0 top-0 h-14" data-tauri-drag-region />
        <PanelButton label="Manage" onClick={() => ui.set({ manageBotId: bot.id })} className="top-3 left-2.5">
          <GearSixIcon size={18} />
        </PanelButton>
        <PanelButton label="Close" onClick={onClose} className="top-3 right-3">
          <XIcon size={18} />
        </PanelButton>

        <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto pt-[68px] pb-6 [scrollbar-width:none]">
          <BotAvatar bot={bot} size={64} follow="always" />
          <p className="mt-[19px] text-x17 leading-[22px] font-medium">
            {bot.name}
          </p>
          <Tabs.Root
            defaultValue="activity"
            className="mt-[19px] flex w-full flex-col items-center"
          >
            <Tabs.List className="relative flex text-x14">
              <Tab value="activity">Activity</Tab>
              <Tab value="library">Library</Tab>
              <Tabs.Indicator className="absolute top-0 left-[var(--active-tab-left)] h-[26px] w-[var(--active-tab-width)] rounded-full bg-hover transition-[left,width] duration-300 ease-[cubic-bezier(0.2,0,0,1)]" />
            </Tabs.List>
            <Tabs.Panel value="activity" className="w-full px-4 pt-[21px]">
              <Activity />
            </Tabs.Panel>
            <Tabs.Panel value="library" className="w-full px-4 pt-5">
              <Library bot={bot} onOpen={onOpenFile} />
            </Tabs.Panel>
          </Tabs.Root>
        </div>
      </div>
    </motion.aside>
  );
}

function Activity() {
  const [routineOn, setRoutineOn] = useState(false);
  const [showSuggested, setShowSuggested] = useState(true);
  return (
    <div className="flex flex-col gap-[26px]">
      <Section title="Routines">
        <Card className="h-14">
          <ClockIcon size={16} className="text-ink-secondary" />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-x14 leading-[18px]">
              Daily email summary
            </span>
            <span className="text-x13 leading-[16px] text-ink-secondary">
              {routineOn ? "Active" : "Paused"}
            </span>
          </div>
          <Switch
            checked={routineOn}
            onChange={setRoutineOn}
            label="Daily email summary"
          />
        </Card>
      </Section>

      {showSuggested && (
        <Section
          title="Suggested"
          action={
            <button
              onClick={() => setShowSuggested(false)}
              className="text-x13 text-ink-secondary transition-colors hover:text-ink"
            >
              Hide
            </button>
          }
        >
          <Card as="button" className="h-11 w-full text-left">
            <CalendarBlankIcon size={16} className="text-ink-secondary" />
            <span className="text-x14">Add to meeting</span>
          </Card>
        </Section>
      )}

      <Section title="Voice chat">
        <Card className="h-10 justify-between">
          <span className="text-x14">Voice</span>
          <button className="-mr-1.5 flex h-7 items-center gap-1 rounded-full px-2 text-x13 transition-colors hover:bg-hover">
            Atlas 1.25x
            <CaretDownIcon
              size={12}
              weight="bold"
              className="text-ink-secondary"
            />
          </button>
        </Card>
      </Section>
    </div>
  );
}

function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex h-4 items-center justify-between px-2.5">
        <h3 className="text-x14 text-ink-secondary">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function Card({
  as: Tag = "div",
  className = "",
  children,
}: {
  as?: "div" | "button";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Tag
      className={`flex items-center gap-3 rounded-xl bg-elevated px-2.5 shadow-[0_0_0_0.5px_var(--c-border-3)] ${Tag === "button" ? "island" : ""} ${className}`}
    >
      {children}
    </Tag>
  );
}

function Tab({
  value,
  children,
}: {
  value: string;
  children: React.ReactNode;
}) {
  return (
    <Tabs.Tab
      value={value}
      className="relative z-10 h-[26px] rounded-full px-[11px] text-ink-secondary transition-colors duration-150 data-[active]:text-ink"
    >
      {children}
    </Tabs.Tab>
  );
}

function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`flex h-5 w-8 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ${checked ? "justify-end bg-ink" : "justify-start bg-secondary-hover"}`}
    >
      <motion.span
        layout
        transition={spring.snappy}
        className="size-4 rounded-full bg-on-ink shadow-[0_1px_2px_rgb(var(--c-shadow)/0.2)]"
      />
    </button>
  );
}

function PanelButton({
  label,
  onClick,
  className,
  children,
}: {
  label: string;
  onClick?: () => void;
  className: string;
  children: React.ReactNode;
}) {
  return (
    <button
      aria-label={label}
      onClick={onClick}
      className={`island absolute z-10 flex size-9 items-center justify-center rounded-full bg-elevated text-ink-secondary shadow-[var(--shadow-inline)] transition-colors hover:text-ink ${className}`}
    >
      {children}
    </button>
  );
}
