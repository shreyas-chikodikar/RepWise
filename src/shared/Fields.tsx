import check from "@material-symbols/svg-400/rounded/check.svg";
import { type ComponentProps, useId } from "react";
import { Icon } from "./Actions";

type FieldProps = Omit<ComponentProps<"input">, "type"> & {
  label: string;
  type?: "text" | "number" | "date";
  error?: string;
  hint?: string;
};

export function Field({
  label,
  type = "text",
  hint,
  error,
  id,
  className = "",
  ...props
}: FieldProps) {
  const generated = useId();
  const fieldId = id ?? generated;
  const description = [
    props["aria-describedby"],
    hint && `${fieldId}-hint`,
    error && `${fieldId}-error`,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="grid min-w-0 gap-2">
      <label htmlFor={fieldId} className="font-medium">
        {label}
      </label>
      <input
        {...props}
        type={type}
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={description || undefined}
        className={`w-full rounded-control border border-outline bg-canvas px-3 py-2 tabular-nums placeholder:text-muted aria-invalid:border-error disabled:bg-disabled disabled:text-muted ${className}`}
      />
      {hint && (
        <p id={`${fieldId}-hint`} className="text-label text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p role="alert" id={`${fieldId}-error`} className="text-label text-error">
          {error}
        </p>
      )}
    </div>
  );
}

type ChoiceProps = Omit<ComponentProps<"input">, "type" | "role" | "children"> & {
  label: string;
  kind?: "checkbox" | "radio" | "switch";
};

export function Choice({ label, kind = "checkbox", ...props }: ChoiceProps) {
  const isSwitch = kind === "switch";
  return (
    <label className="flex min-h-touch items-center gap-3 has-disabled:text-muted">
      <input
        {...props}
        type={kind === "radio" ? "radio" : "checkbox"}
        role={isSwitch ? "switch" : undefined}
        className={isSwitch ? "peer sr-only" : "size-5 shrink-0"}
      />
      {isSwitch && (
        <span
          aria-hidden="true"
          className="flex h-7 w-12 shrink-0 items-center rounded-full border border-outline bg-raised px-1 text-ink transition-colors before:size-4 before:rounded-full before:bg-current peer-checked:justify-end peer-checked:border-aqua peer-checked:bg-aqua peer-checked:text-on-aqua peer-focus-visible:outline-3 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-focus"
        />
      )}
      {label}
    </label>
  );
}

type SegmentsProps<T extends string> = {
  label: string;
  options: readonly T[];
  value: T | undefined;
  onChange: (value: T) => void;
};

export function Segments<T extends string>({ label, options, value, onChange }: SegmentsProps<T>) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 font-medium">{label}</legend>
      <div className="flex flex-wrap gap-1 rounded-control bg-canvas p-1">
        {options.map((option) => (
          <label
            key={option}
            className="flex min-h-touch min-w-[3.5rem] flex-auto items-center justify-center gap-1 rounded-xl border border-transparent px-2 font-semibold text-muted transition-colors hover:bg-raised has-checked:border-aqua has-checked:bg-selected has-checked:text-aqua has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
          >
            <input
              type="radio"
              className="sr-only"
              name={name}
              value={option}
              checked={value === option}
              onChange={() => onChange(option)}
            />
            {value === option && <Icon src={check} size={19} />}
            {option}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Chip({
  label,
  selected,
  onChange,
}: {
  label: string;
  selected: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => onChange(!selected)}
      className="pressable inline-flex min-h-touch items-center gap-1.5 rounded-full border border-outline px-4 font-medium hover:bg-raised aria-pressed:border-aqua aria-pressed:bg-selected aria-pressed:text-aqua"
    >
      {selected && <Icon src={check} size={18} />}
      {label}
    </button>
  );
}
