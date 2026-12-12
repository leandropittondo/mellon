import type { ButtonHTMLAttributes } from "react";

const VARIANTS = {
  primary:
    "bg-ink text-on-ink hover:bg-ink-hover disabled:bg-active disabled:text-ink-quaternary",
  secondary:
    "bg-secondary text-ink hover:bg-secondary-hover disabled:text-ink-quaternary",
  danger: "bg-danger text-white hover:bg-[#c82532] disabled:opacity-40",
} as const;

const SIZES = {
  sm: "h-7 px-3 text-x14",
  md: "h-8 px-3.5 text-x14",
  lg: "h-9 px-4 text-x15",
} as const;

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
};

export function Button({
  variant = "secondary",
  size = "md",
  className = "",
  type = "button",
  ...rest
}: Props) {
  return (
    <button
      type={type}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full font-medium whitespace-nowrap transition-colors duration-[120ms] outline-none disabled:pointer-events-none ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...rest}
    />
  );
}
