import close from "@material-symbols/svg-400/rounded/close.svg";
import error from "@material-symbols/svg-400/rounded/error.svg";
import inbox from "@material-symbols/svg-400/rounded/inbox.svg";
import info from "@material-symbols/svg-400/rounded/info.svg";
import type { ReactNode } from "react";
import { Icon, IconButton } from "./Actions";

export function Progress({
  label,
  value,
  max = 100,
}: {
  label: string;
  value?: number;
  max?: number;
}) {
  return (
    <label className="grid gap-2">
      <span className="flex flex-wrap justify-between gap-2 font-medium">
        {label}
        {value !== undefined && (
          <span aria-hidden="true" className="text-aqua tabular-nums">
            {Math.round((value / max) * 100)}%
          </span>
        )}
      </span>
      <progress
        aria-label={label}
        className="h-2 w-full overflow-hidden rounded-full bg-divider accent-aqua [&::-webkit-progress-bar]:bg-divider [&::-webkit-progress-value]:bg-aqua [&::-moz-progress-bar]:bg-aqua"
        max={max}
        value={value}
      />
    </label>
  );
}

interface StateProps {
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action, art }: StateProps & { art?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      {art ?? (
        <span className="text-aqua">
          <Icon src={inbox} size={36} />
        </span>
      )}
      <h2 className="text-title">{title}</h2>
      {description && <p className="max-w-sm text-muted">{description}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ title, description, action }: StateProps) {
  return (
    <div className="grid gap-3">
      <div role="alert">
        <h2 className="flex items-center gap-2 text-title text-error">
          <Icon src={error} />
          {title}
        </h2>
        {description && <p className="mt-2 text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function LoadingState({ label }: { label: string }) {
  return (
    <div role="status" className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className="size-5 shrink-0 rounded-full border-2 border-aqua border-r-transparent motion-safe:animate-spin"
      />
      {label}
    </div>
  );
}

export function Toast({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  return (
    <div className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 mx-auto max-w-md">
      <div
        className={
          message
            ? "flex items-center gap-3 rounded-control border border-outline bg-raised py-1 pr-1 pl-4 shadow-lg"
            : ""
        }
      >
        {message && (
          <span className="text-aqua">
            <Icon src={info} />
          </span>
        )}
        <p role="status" aria-atomic="true" className="grow">
          {message}
        </p>
        {message && <IconButton icon={close} label="Dismiss notification" onClick={onDismiss} />}
      </div>
    </div>
  );
}
