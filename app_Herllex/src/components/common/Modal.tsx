import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { Button } from "./Button";

interface ModalProps {
  open: boolean;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  onClose: () => void;
  aboveDrawer?: boolean;
}

export function Modal({ open, title, description, children, footer, onClose, aboveDrawer = false }: ModalProps) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.querySelector<HTMLElement>("button:not([disabled])")?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (dialogRef.current?.querySelector('[aria-haspopup="listbox"][aria-expanded="true"], [aria-haspopup="menu"][aria-expanded="true"]')) return;
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ));
      if (!focusable.length) {
        event.preventDefault();
        dialogRef.current.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialogRef.current.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialogRef.current.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div className={`fixed inset-0 ${aboveDrawer ? "z-[120]" : "z-[100]"} flex min-h-dvh w-full items-center justify-center bg-slate-950/55 p-3 backdrop-blur-sm sm:p-4`}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={description ? descriptionId : undefined} tabIndex={-1} className="flex max-h-[calc(100dvh-2rem)] min-w-0 w-full max-w-xl flex-col overflow-hidden rounded-lg bg-white shadow-2xl ring-1 ring-slate-950/10">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <h2 id={titleId} className="break-words text-lg font-semibold text-slate-950">{title}</h2>
            {description ? <p id={descriptionId} className="mt-1 break-words text-sm text-slate-500">{description}</p> : null}
          </div>
          <Button
            aria-label="Cerrar modal"
            icon={<X className="h-4 w-4" />}
            onClick={onClose}
            size="icon"
            type="button"
            variant="ghost"
          />
        </div>
        <div className="min-w-0 overflow-y-auto p-4 sm:p-5">{children}</div>
        {footer ? <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-4 [&>div]:flex-col-reverse [&>div>button]:w-full sm:px-5 sm:[&>div]:flex-row sm:[&>div>button]:w-auto">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}
