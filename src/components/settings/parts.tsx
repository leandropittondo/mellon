import type { ReactNode } from "react";

// Settings geometry: section titles inset 14px in
// secondary text, 12px cards with a 0.5px tertiary outline, rows of at least
// 60px inset 16px with hairline separators, controls pushed to the end.

export function Section({
  title,
  action,
  footer,
  children,
}: {
  title?: ReactNode;
  action?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      {(title || action) && (
        <div className="flex h-5 items-center justify-between pr-1 pl-3.5">
          <h3 className="m-0 text-x14 font-normal text-ink-secondary">
            {title}
          </h3>
          {action}
        </div>
      )}
      {children}
      {footer && (
        <p className="m-0 -mt-0.5 pr-1 pl-3.5 text-x13 leading-[18px] text-ink-quaternary">
          {footer}
        </p>
      )}
    </section>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`overflow-clip rounded-xl bg-elevated outline outline-[0.5px] -outline-offset-[0.5px] outline-border-3 ${className}`}
    >
      {children}
    </div>
  );
}

export function Row({
  label,
  hint,
  lead,
  children,
  className = "",
}: {
  label: ReactNode;
  hint?: ReactNode;
  lead?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`mx-4 flex min-h-[60px] items-center gap-5 border-t-[0.5px] border-border-3 py-3 first:border-t-0 ${className}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {lead}
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-x15 leading-[22px] text-ink">{label}</span>
          {hint && (
            <span className="text-x13 leading-[18px] text-ink-tertiary">
              {hint}
            </span>
          )}
        </div>
      </div>
      {children && (
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {children}
        </div>
      )}
    </div>
  );
}

export function PaneTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="m-0 pt-8 pr-8 pb-1.5 pl-[46px] text-x22 leading-7 font-medium text-ink">
      {children}
    </h2>
  );
}

export function Pane({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-6 px-8 pt-5 pb-8">{children}</div>;
}
