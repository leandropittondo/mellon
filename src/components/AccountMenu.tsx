import { Menu } from "@base-ui/react/menu";
import { ChartBarIcon, GearSixIcon, KeyboardIcon, RecordIcon, SidebarSimpleIcon, SquaresFourIcon } from "@phosphor-icons/react";
import { openSettings, prefs, ui } from "../lib/app";
import { openNotes } from "../lib/meetings";

const ROW =
  "flex h-8 items-center gap-2 rounded-[10px] px-2.5 text-ink outline-none data-[highlighted]:bg-hover [&>svg]:size-4 [&>svg]:text-icon-secondary";

/** The menu under the list of Bots, for what isn't about one Bot. */
export function AccountMenu() {
  return (
    <Menu.Root>
      <Menu.Trigger
        className="flex h-9 items-center gap-2.5 rounded-full pr-3.5 pl-2.5 text-x14 text-ink-secondary outline-none transition-colors duration-[var(--duration-fast)] hover:bg-hover hover:text-ink focus-visible:shadow-[inset_0_0_0_1.5px_var(--c-accent-ring)] data-[popup-open]:bg-hover data-[popup-open]:text-ink"
      >
        <GearSixIcon size={17} />
        Settings
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="top" align="start" sideOffset={6} className="z-40">
          <Menu.Popup className="popover flex w-[226px] flex-col gap-0.5 rounded-[16px] bg-elevated p-[5px] text-x14 leading-[20px] shadow-[var(--shadow-popover)] outline-none">
            <Row icon={<SquaresFourIcon />} label="Connect apps" onClick={() => ui.set({ connectAppsOpen: true, connectForBot: null, connectTo: null })} />
            <Row icon={<RecordIcon />} label="Meetings" onClick={() => void openNotes()} />
            <Row icon={<ChartBarIcon />} label="Usage" onClick={() => openSettings("usage")} />
            <Row icon={<KeyboardIcon />} label="Keyboard shortcuts" trailing="⌘/" onClick={() => ui.set({ shortcutsOpen: true })} />
            <Row icon={<SidebarSimpleIcon />} label="Hide the list of Bots" trailing="⌃⌘S" onClick={() => prefs.set({ railOpen: false })} />
            <Menu.Separator className="mx-2 my-1 h-px bg-border-3" />
            <Row icon={<GearSixIcon />} label="Settings" trailing="⌘," onClick={() => openSettings()} />
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function Row({ icon, label, trailing, onClick }: { icon: React.ReactNode; label: string; trailing?: string; onClick: () => void }) {
  return (
    <Menu.Item className={ROW} onClick={onClick}>
      {icon}
      <span className="flex-1">{label}</span>
      {trailing && <span className="text-ink-tertiary">{trailing}</span>}
    </Menu.Item>
  );
}
