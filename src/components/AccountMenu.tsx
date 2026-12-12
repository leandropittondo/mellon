import { useState } from "react";
import { Menu } from "@base-ui/react/menu";
import { Button } from "./ui/Button";
import {
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
} from "./ui/Dialog";
import { toast } from "./ui/Toast";
import { openSettings, ui } from "../lib/app";
import {
  ArrowCircleUpIcon,
  BookOpenIcon,
  CaretRightIcon,
  DeviceMobileIcon,
  GaugeIcon,
  GearSixIcon,
  SignOutIcon,
  SparkleIcon,
  UserPlusIcon,
  UsersIcon,
} from "@phosphor-icons/react";

// Geometry: 226px popup with 5px padding, opening 4px above the
// account button and aligned to its leading edge; 32px rows 2px apart, 14px
// icons, and inset hairline dividers between groups.
export function AccountMenu() {
  const [signOutOpen, setSignOutOpen] = useState(false);
  return (
    <>
      <Menu.Root>
        <Menu.Trigger
          aria-label="Open account menu"
          className="island relative flex size-9 items-center justify-center rounded-full bg-elevated text-x14 text-ink shadow-[var(--shadow-inline)] outline-none transition-colors duration-[var(--duration-fast)] hover:bg-elevated-hover data-[popup-open]:bg-elevated-hover"
        >
          U
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner side="bottom" align="end" sideOffset={6} className="z-40">
            <Menu.Popup className="popover flex w-[226px] flex-col gap-0.5 rounded-[16px] bg-elevated p-[5px] text-x14 leading-[20px] shadow-[var(--shadow-popover)] outline-none">
              <Row
                icon={<GaugeIcon />}
                label="Pro"
                trailing="4% used"
                onClick={() => openSettings("usage")}
              />
              <Row icon={<ArrowCircleUpIcon />} label="Upgrade plan" />
              <Row
                icon={<UsersIcon />}
                label="Invite teammates"
                onClick={() => toast("Invite link copied", { type: "success" })}
              />
              <Divider />
              <Row icon={<DeviceMobileIcon />} label="Get the iOS App" />
              <Row icon={<SparkleIcon />} label="Changelog" />
              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger className={ROW}>
                  <Icon>
                    <BookOpenIcon />
                  </Icon>
                  <span className="flex-1">Support</span>
                  <CaretRightIcon size={12} className="text-ink-tertiary" />
                </Menu.SubmenuTrigger>
                <Menu.Portal>
                  <Menu.Positioner
                    side="right"
                    align="start"
                    sideOffset={4}
                    alignOffset={-5}
                  >
                    <Menu.Popup className="popover flex w-[200px] flex-col gap-0.5 rounded-[16px] bg-elevated p-[5px] text-x14 leading-[20px] shadow-[var(--shadow-popover)] outline-none">
                      <Row label="Help center" />
                      <Row
                        label="Keyboard shortcuts"
                        onClick={() => ui.set({ shortcutsOpen: true })}
                      />
                      <Row label="Send feedback" />
                      <Row label="About" />
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.SubmenuRoot>
              <Row
                icon={<GearSixIcon />}
                label="Settings"
                trailing="⌘,"
                onClick={() => openSettings()}
              />
              <Divider />
              <Row icon={<UserPlusIcon />} label="Add account" />
              <Row
                icon={<SignOutIcon />}
                label="Sign out"
                onClick={() => setSignOutOpen(true)}
              />
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <Dialog open={signOutOpen} onOpenChange={setSignOutOpen} size="sm">
        <DialogHeader title="Sign out?" />
        <DialogBody>
          <DialogDescription className="text-center">
            Your Bots keep running. You can sign back in at any time.
          </DialogDescription>
        </DialogBody>
        <DialogFooter>
          <Button className="flex-1" onClick={() => setSignOutOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            className="flex-1"
            onClick={() => {
              setSignOutOpen(false);
              toast("Signed out", { type: "success" });
            }}
          >
            Sign out
          </Button>
        </DialogFooter>
      </Dialog>
    </>
  );
}

const ROW =
  "flex h-8 items-center gap-1.5 rounded-[10px] px-2.5 text-ink outline-none data-[highlighted]:bg-hover data-[popup-open]:bg-hover";

function Row({
  icon,
  label,
  trailing,
  onClick,
}: {
  icon?: React.ReactNode;
  label: string;
  trailing?: string;
  onClick?: () => void;
}) {
  return (
    <Menu.Item className={ROW} onClick={onClick}>
      {icon && <Icon>{icon}</Icon>}
      <span className="flex-1">{label}</span>
      {trailing && <span className="text-ink-tertiary">{trailing}</span>}
    </Menu.Item>
  );
}

function Icon({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex size-4 items-center justify-center text-[14px] text-icon-secondary">
      {children}
    </span>
  );
}

function Divider() {
  return <Menu.Separator className="mx-2 my-1 h-px bg-border-3" />;
}
