import { Dialog } from "@base-ui/react/dialog";
import {
  ChartBarIcon,
  GearSixIcon,
  LockKeyIcon,
  RobotIcon,
  ShieldCheckIcon,
  UserCircleIcon,
  UserPlusIcon,
  XIcon,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useState, type ReactNode } from "react";
import { ScrollArea } from "../ScrollArea";
import { type SettingsSection, ui } from "../../lib/app";
import { useStore } from "../../lib/store";
import { toast } from "../ui/Toast";
import {
  AccountPane,
  BotPane,
  GeneralPane,
  PermissionsPane,
  UsagePane,
  VaultPane,
} from "./panes";

const NAV: { id: SettingsSection; label: string; icon: ReactNode }[] = [
  { id: "general", label: "General", icon: <GearSixIcon /> },
  { id: "account", label: "Account", icon: <UserCircleIcon /> },
  { id: "usage", label: "Usage", icon: <ChartBarIcon /> },
  { id: "bot", label: "Bot", icon: <RobotIcon /> },
  { id: "permissions", label: "Permissions", icon: <ShieldCheckIcon /> },
  { id: "vault", label: "Vault", icon: <LockKeyIcon /> },
];

const PANES: Record<SettingsSection, () => ReactNode> = {
  general: GeneralPane,
  account: AccountPane,
  usage: UsagePane,
  bot: BotPane,
  permissions: PermissionsPane,
  vault: VaultPane,
};

export function SettingsDialog() {
  const open = useStore(ui, (s) => s.settingsOpen);
  const section = useStore(ui, (s) => s.settingsSection);
  const label = NAV.find((n) => n.id === section)!.label;
  const ActivePane = PANES[section];

  return (
    <Dialog.Root open={open} onOpenChange={(o) => ui.set({ settingsOpen: o })}>
      <Dialog.Portal>
        <Dialog.Backdrop className="dialog-backdrop fixed inset-0 z-50 bg-scrim" />
        <Dialog.Viewport className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <Dialog.Popup
            className="dialog-popup relative flex overflow-hidden rounded-[20px] bg-chrome-pane text-ink shadow-[var(--shadow-modal)] outline-none"
            style={{
              width: "min(900px, 100vw - 32px)",
              height: "min(640px, 100vh - 32px)",
            }}
          >
            <Dialog.Title className="sr-only">Settings</Dialog.Title>
            <nav className="flex w-[220px] shrink-0 flex-col gap-0.5 px-3 pt-[52px] pb-3">
              {NAV.map((n) => (
                <button
                  key={n.id}
                  onClick={() => ui.set({ settingsSection: n.id })}
                  data-active={n.id === section || undefined}
                  className="flex h-9 w-full items-center gap-[9px] rounded-lg px-[9px] text-left text-x15 text-ink transition-colors duration-[120ms] outline-none hover:bg-hover data-[active]:bg-active [&_svg]:size-[18px]"
                >
                  {n.icon}
                  {n.label}
                </button>
              ))}
              <button
                onClick={() => toast("Invite link copied", { type: "success" })}
                className="mt-auto flex h-9 w-full items-center gap-[9px] rounded-lg px-[9px] text-left text-x15 text-ink transition-colors duration-[120ms] outline-none hover:bg-hover [&_svg]:size-[18px]"
              >
                <UserPlusIcon />
                Invite teammates
              </button>
            </nav>
            <ScrollPane key={section} title={label}>
              <ActivePane />
            </ScrollPane>
            <Dialog.Close
              aria-label="Close"
              className="absolute top-2.5 right-2.5 z-10 flex size-8 items-center justify-center rounded-full text-ink-tertiary transition-colors duration-[120ms] outline-none hover:bg-hover hover:text-ink"
            >
              <XIcon size={16} />
            </Dialog.Close>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Content column; once the large title scrolls away a compact centered bar fades in. */
function ScrollPane({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const [compact, setCompact] = useState(false);
  return (
    <div className="relative min-w-0 flex-1 overflow-hidden">
      <AnimatePresence>
        {compact && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className="absolute inset-x-0 top-0 z-[5] flex h-12 items-center justify-center border-b-[0.5px] border-border-3 bg-chrome-pane/95 text-x15 font-medium backdrop-blur"
          >
            {title}
          </motion.div>
        )}
      </AnimatePresence>
      <ScrollArea
        className="h-full"
        fade={false}
        onScrollTop={(t) => setCompact(t > 44)}
      >
        <h2 className="m-0 pt-8 pr-14 pb-1.5 pl-[46px] text-x22 leading-7 font-medium">
          {title}
        </h2>
        {children}
      </ScrollArea>
    </div>
  );
}
