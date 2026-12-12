import { Toast as Base } from "@base-ui/react/toast";
import { CheckCircleIcon, WarningCircleIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";

export const toastManager = Base.createToastManager();

type ToastType = "default" | "success" | "error";

/** Fire a toast from anywhere, including outside React. */
export function toast(
  title: string,
  opts: {
    type?: ToastType;
    description?: string;
    timeout?: number;
    action?: { label: string; onClick: () => void };
  } = {},
) {
  return toastManager.add({
    title,
    description: opts.description,
    type: opts.type,
    timeout: opts.timeout ?? (opts.action ? 6000 : 4000),
    actionProps: opts.action
      ? { children: opts.action.label, onClick: opts.action.onClick }
      : undefined,
  });
}

export function ToastProvider({ children }: { children: ReactNode }) {
  return (
    <Base.Provider toastManager={toastManager} limit={3}>
      {children}
      <Base.Portal>
        <Base.Viewport className="fixed bottom-[76px] left-1/2 z-[60] w-[min(320px,100vw-32px)] -translate-x-1/2 outline-none">
          <ToastList />
        </Base.Viewport>
      </Base.Portal>
    </Base.Provider>
  );
}

function ToastList() {
  const { toasts } = Base.useToastManager();
  return toasts.map((t) => (
    <Base.Root key={t.id} toast={t} swipeDirection="down" className="toast">
      <Base.Content className="flex min-h-11 items-center gap-2.5 rounded-2xl bg-ink py-2.5 pr-2 pl-3.5 text-on-ink">
        {t.type === "success" && (
          <CheckCircleIcon
            size={18}
            weight="fill"
            className="shrink-0 text-[#3fa266]"
          />
        )}
        {t.type === "error" && (
          <WarningCircleIcon
            size={18}
            weight="fill"
            className="shrink-0 text-danger"
          />
        )}
        <div className="min-w-0 flex-1">
          <Base.Title className="m-0 text-x14 leading-5 font-medium" />
          <Base.Description className="m-0 text-x13 leading-[18px] opacity-70" />
        </div>
        {t.actionProps && (
          <Base.Action className="flex h-7 shrink-0 items-center rounded-full bg-on-ink/15 px-2.5 text-x13 font-medium transition-colors hover:bg-on-ink/25" />
        )}
        <Base.Close
          aria-label="Close toast"
          className="flex h-7 shrink-0 items-center rounded-full px-2.5 text-x13 opacity-70 transition-opacity hover:opacity-100"
        >
          Dismiss
        </Base.Close>
      </Base.Content>
    </Base.Root>
  ));
}
