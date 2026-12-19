import { Select as BaseSelect } from "@base-ui/react/select";
import { Switch as BaseSwitch } from "@base-ui/react/switch";
import { CaretDownIcon, CheckIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";

/** Switch: 40x24 track, ink when on, 20px thumb. */
export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
}) {
  return (
    <BaseSwitch.Root
      checked={checked}
      onCheckedChange={onChange}
      aria-label={label}
      className="relative inline-flex h-6 w-10 shrink-0 rounded-full bg-secondary-hover p-0.5 transition-colors duration-200 ease-[var(--ease-sharp)] outline-none data-[checked]:bg-accent focus-visible:shadow-[0_0_0_2px_var(--c-accent-ring)]"
    >
      <BaseSwitch.Thumb className="size-5 rounded-full bg-white data-[checked]:bg-on-ink shadow-[0_1px_2px_rgb(0_0_0/0.18),0_0_0_0.5px_rgb(0_0_0/0.04)] transition-transform duration-200 ease-[var(--ease-sharp)] data-[checked]:translate-x-4" />
    </BaseSwitch.Root>
  );
}

export type Option = { value: string; label: ReactNode };

/** Compact select: hairline-bordered trigger, popover list with a check. */
export function Select({
  value,
  onChange,
  options,
  label,
  align = "end",
}: {
  value: string;
  onChange: (v: string) => void;
  options: Option[];
  label?: string;
  align?: "start" | "end";
}) {
  return (
    <BaseSelect.Root
      value={value}
      onValueChange={(v) => v != null && onChange(v as string)}
      items={options}
    >
      <BaseSelect.Trigger
        aria-label={label}
        className="inline-flex h-8 max-w-[260px] items-center gap-1 rounded-[10px] bg-elevated pr-2 pl-2.5 text-x14 text-ink shadow-[0_0_0_0.5px_var(--c-border-2)] transition-colors duration-[120ms] outline-none hover:bg-elevated-hover data-[popup-open]:bg-elevated-hover"
      >
        <BaseSelect.Value className="truncate" />
        <CaretDownIcon
          size={12}
          weight="bold"
          className="shrink-0 text-ink-tertiary"
        />
      </BaseSelect.Trigger>
      <BaseSelect.Portal>
        <BaseSelect.Positioner
          sideOffset={4}
          align={align}
          alignItemWithTrigger={false}
          className="z-[70]"
        >
          <BaseSelect.Popup className="popover flex max-h-[min(360px,var(--available-height))] min-w-[var(--anchor-width)] flex-col gap-0.5 overflow-y-auto rounded-[16px] bg-elevated p-1.5 text-x14 leading-5 shadow-[var(--shadow-popover)] outline-none">
            {options.map((o) => (
              <BaseSelect.Item
                key={o.value}
                value={o.value}
                className="flex h-8 cursor-pointer items-center gap-1.5 rounded-[10px] pr-2.5 pl-2.5 text-ink outline-none select-none data-[highlighted]:bg-hover"
              >
                <BaseSelect.ItemText className="flex-1 whitespace-nowrap">
                  {o.label}
                </BaseSelect.ItemText>
                <BaseSelect.ItemIndicator className="text-ink">
                  <CheckIcon size={14} weight="bold" />
                </BaseSelect.ItemIndicator>
              </BaseSelect.Item>
            ))}
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] bg-elevated px-1 font-sans text-x13 text-ink-secondary shadow-[0_0_0_0.5px_var(--c-border-2)]">
      {children}
    </kbd>
  );
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const { className = "", ...rest } = props;
  return (
    <input
      {...rest}
      className={`h-9 w-full rounded-[10px] bg-elevated px-3 text-x15 text-ink shadow-[0_0_0_0.5px_var(--c-border-2)] transition-shadow outline-none placeholder:text-ink-quaternary focus:shadow-[0_0_0_0.5px_var(--c-border-1),0_0_0_3px_var(--c-hover)] ${className}`}
    />
  );
}
