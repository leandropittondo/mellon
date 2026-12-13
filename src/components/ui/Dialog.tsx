import { Dialog as Base } from "@base-ui/react/dialog";
import { CaretLeftIcon, XIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";

// Dialog widths: min(N, 100vw - 32px).
const SIZES = { sm: 320, md: 440, lg: 560, xl: 900 } as const;

type DialogProps = {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactNode;
  size?: keyof typeof SIZES;
  className?: string;
  children: ReactNode;
};

export function Dialog({
  open,
  onOpenChange,
  trigger,
  size = "md",
  className = "",
  children,
}: DialogProps) {
  return (
    <Base.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Base.Trigger render={trigger as React.ReactElement} />}
      <Base.Portal>
        <Base.Backdrop className="dialog-backdrop fixed inset-0 z-50 bg-scrim" />
        <Base.Viewport className="dialog-viewport fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4">
          <Base.Popup
            className={`dialog-popup relative flex max-h-full flex-col overflow-hidden rounded-[20px] bg-elevated text-ink shadow-[var(--shadow-modal)] outline-none ${className}`}
            style={{ width: `min(${SIZES[size]}px, 100vw - 32px)` }}
          >
            {children}
          </Base.Popup>
        </Base.Viewport>
      </Base.Portal>
    </Base.Root>
  );
}

/** Centered title with a close button, as in "Create new Bot". */
export function DialogHeader({
  title,
  onClose,
  onBack,
}: {
  title: ReactNode;
  onClose?: boolean;
  onBack?: () => void;
}) {
  return (
    <div className="relative flex h-14 shrink-0 items-center justify-center px-12">
      {onBack && (
        <button
          aria-label="Back"
          onClick={onBack}
          className="absolute top-1/2 left-3 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-ink-tertiary transition-colors duration-[120ms] outline-none hover:bg-hover hover:text-ink"
        >
          <CaretLeftIcon size={16} />
        </button>
      )}
      <Base.Title className="m-0 truncate text-x15 font-medium">
        {title}
      </Base.Title>
      {onClose !== false && (
        <DialogClose className="absolute top-1/2 right-3 -translate-y-1/2" />
      )}
    </div>
  );
}

export function DialogClose({ className = "" }: { className?: string }) {
  return (
    <Base.Close
      aria-label="Close"
      className={`flex size-8 items-center justify-center rounded-full text-ink-tertiary transition-colors duration-[120ms] outline-none hover:bg-hover hover:text-ink ${className}`}
    >
      <XIcon size={16} />
    </Base.Close>
  );
}

export function DialogDescription({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <Base.Description
      className={`m-0 text-x14 text-ink-secondary ${className}`}
    >
      {children}
    </Base.Description>
  );
}

export function DialogBody({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`min-h-0 flex-1 overflow-y-auto px-4 ${className}`}>
      {children}
    </div>
  );
}

export function DialogFooter({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex shrink-0 gap-2 p-4 ${className}`}>{children}</div>
  );
}

export { Base as DialogPrimitive };
