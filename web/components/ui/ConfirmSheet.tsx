"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useSheetDrag } from "./useSheetDrag";

export interface ConfirmOptions {
  title: string;
  text?: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
}

interface ConfirmSheetProps extends ConfirmOptions {
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmSheet({
  title,
  text,
  confirmLabel,
  cancelLabel = "Отмена",
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmSheetProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const dragHandlers = useSheetDrag(onCancel);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    cancelRef.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus({ preventScroll: true });
    };
  }, [onCancel]);

  return createPortal(
    <>
      <div className="sheet-backdrop" onClick={onCancel} />
      <div {...dragHandlers} className="sheet confirm-sheet" role="alertdialog" aria-modal="true" aria-labelledby="confirm-sheet-title" aria-describedby={text ? "confirm-sheet-text" : undefined}>
        <div className="sheet__grabber" />
        <div className="confirm-sheet__body">
          <h2 className="confirm-sheet__title" id="confirm-sheet-title">{title}</h2>
          {text && <p className="confirm-sheet__text" id="confirm-sheet-text">{text}</p>}
        </div>
        <div className="confirm-sheet__buttons">
          <button
            type="button"
            className={`btn btn--lg btn--block ${destructive ? "btn--danger" : "btn--primary"}`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
          <button ref={cancelRef} type="button" className="btn btn--lg btn--block btn--secondary" onClick={onCancel}>
            {cancelLabel}
          </button>
        </div>
      </div>
    </>,
    document.body,
  );
}

/** Promise-based confirmation rendered as a bottom sheet instead of the system dialog. */
export function useConfirm() {
  const [request, setRequest] = useState<ConfirmOptions | null>(null);
  const resolveRef = useRef<((ok: boolean) => void) | null>(null);

  const confirm = useCallback((options: ConfirmOptions) => new Promise<boolean>((resolve) => {
    resolveRef.current?.(false);
    resolveRef.current = resolve;
    setRequest(options);
  }), []);

  const settle = useCallback((ok: boolean) => {
    resolveRef.current?.(ok);
    resolveRef.current = null;
    setRequest(null);
  }, []);
  const onConfirm = useCallback(() => settle(true), [settle]);
  const onCancel = useCallback(() => settle(false), [settle]);

  const sheet = request ? (
    <ConfirmSheet
      title={request.title}
      text={request.text}
      confirmLabel={request.confirmLabel}
      cancelLabel={request.cancelLabel}
      destructive={request.destructive}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  ) : null;

  return { confirm, sheet };
}
