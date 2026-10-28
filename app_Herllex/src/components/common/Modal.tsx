import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Button } from "./Button";

interface ModalProps {
  open: boolean;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  onClose: () => void;
}

export function Modal({ open, title, description, children, footer, onClose }: ModalProps) {
  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex min-h-dvh w-dvw items-center justify-center bg-slate-950/55 p-3 backdrop-blur-sm sm:p-4">
      <div className="flex max-h-[calc(100dvh-2rem)] w-full max-w-xl flex-col overflow-hidden rounded-lg bg-white shadow-2xl ring-1 ring-slate-950/10">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <h2 className="break-words text-lg font-semibold text-slate-950">{title}</h2>
            {description ? <p className="mt-1 break-words text-sm text-slate-500">{description}</p> : null}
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
