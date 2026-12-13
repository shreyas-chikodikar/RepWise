import type { ComponentProps, ReactNode } from "react";

export function Icon({ src, size = 24 }: { src: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block shrink-0 bg-current align-middle forced-color-adjust-none"
      style={{ mask: `url("${src}") center / contain no-repeat`, width: size, height: size }}
    />
  );
}

const tones = {
  primary:
    "rounded-control bg-aqua text-on-aqua enabled:hover:bg-hover enabled:active:bg-pressed aria-pressed:border-aqua aria-pressed:bg-selected aria-pressed:text-aqua",
  secondary:
    "rounded-full bg-selected text-aqua enabled:hover:border-aqua enabled:active:bg-canvas",
  outline:
    "rounded-full border-outline text-aqua enabled:hover:bg-raised enabled:active:bg-selected",
};

type ButtonProps = ComponentProps<"button"> & { variant?: keyof typeof tones };

export function Button({
  variant = "primary",
  type = "button",
  className = "",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`pressable inline-flex min-h-touch min-w-touch items-center justify-center gap-2 border px-4 py-2 font-bold disabled:bg-disabled disabled:text-muted disabled:border-transparent ${variant === "outline" ? "" : "border-transparent"} ${tones[variant]} ${className}`}
      {...props}
    />
  );
}

export const iconAction =
  "inline-flex size-touch shrink-0 items-center justify-center rounded-full text-ink transition-colors hover:bg-raised hover:text-aqua active:bg-selected";

type IconButtonProps = Omit<ComponentProps<"button">, "children" | "aria-label"> & {
  label: string;
  icon: string;
};

export function IconButton({
  label,
  icon,
  className = "",
  type = "button",
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`${iconAction} disabled:text-muted ${className}`}
      {...props}
    >
      <Icon src={icon} />
    </button>
  );
}

export function Card({
  elevated = false,
  children,
  className = "",
}: {
  elevated?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`min-w-0 rounded-card p-[min(5vw,1.25rem)] ${elevated ? "bg-raised" : "bg-surface"} ${className}`}
    >
      {children}
    </div>
  );
}
