import { Menu } from "@base-ui/react/menu";
import { ChartBarIcon, DotsThreeIcon, GearSixIcon, KeyboardIcon, RecordIcon, SquaresFourIcon } from "@phosphor-icons/react";
import { openSettings, ui } from "../lib/app";
import { openNotes } from "../lib/meetings";

const ROW =
  "flex h-8 items-center gap-2 rounded-[10px] px-2.5 text-ink outline-none data-[highlighted]:bg-hover [&>svg]:size-4 [&>svg]:text-icon-secondary";

/** The menu at the top right, for what isn't about one Bot. */
export function AccountMenu() {
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label="Open menu"
        className="island relative flex size-9 items-center justify-center rounded-full bg-elevated text-ink shadow-[var(--shadow-inline)] outline-none transition-colors duration-[var(--duration-fast)] hover:bg-elevated-hover data-[popup-open]:bg-elevated-hover"
      >
        <DotsThreeIcon size={20} weight="bold" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="bottom" align="end" sideOffset={6} className="z-40">
          <Menu.Popup className="popover flex w-[226px] flex-col gap-0.5 rounded-[16px] bg-elevated p-[5px] text-x14 leading-[20px] shadow-[var(--shadow-popover)] outline-none">
            <Row icon={<SquaresFourIcon />} label="Connect apps" onClick={() => ui.set({ connectAppsOpen: true, connectForBot: null, connectTo: null })} />
            <Row icon={<RecordIcon />} label="Meetings" onClick={() => void openNotes()} />
            <Row icon={<ChartBarIcon />} label="Usage" onClick={() => openSettings("usage")} />
            <Row icon={<KeyboardIcon />} label="Keyboard shortcuts" trailing="⌘/" onClick={() => ui.set({ shortcutsOpen: true })} />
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
