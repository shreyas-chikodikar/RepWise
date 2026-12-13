import close from "@material-symbols/svg-400/rounded/close.svg";
import { type ReactNode, useId, useLayoutEffect, useRef } from "react";
import { Button, IconButton } from "./Actions";

interface OverlayProps {
  title: string;
  onDismiss: () => void;
  children: ReactNode;
  sheet?: boolean;
}

// Mount only while open. The native dialog owns focus containment and restoration.
export function Overlay({ title, onDismiss, children, sheet = false }: OverlayProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const position = sheet
    ? "mt-auto mb-0 w-full max-w-lg rounded-t-sheet pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:mb-auto sm:rounded-sheet"
    : "my-auto w-[calc(100%-2rem)] max-w-md rounded-sheet";
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      className={`mx-auto max-h-[90dvh] overflow-auto overscroll-contain bg-raised p-5 text-ink ${position}`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id={id} className="text-title">
          {title}
        </h2>
        <IconButton label="Close" icon={close} onClick={onDismiss} />
      </div>
      {children}
    </dialog>
  );
}

export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  onConfirm,
  onDismiss,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  onDismiss: () => void;
}) {
  return (
    <Overlay title={title} onDismiss={onDismiss}>
      <p className="text-muted">{description}</p>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <Button variant="outline" onClick={onDismiss}>
          Cancel
        </Button>
        <Button onClick={onConfirm}>{confirmLabel}</Button>
      </div>
    </Overlay>
  );
}
