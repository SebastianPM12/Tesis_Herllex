import { AlertCircle, CheckCircle2 } from "lucide-react";
import { cn } from "../../utils/classNames";

interface FormFieldProps {
  label: string;
  error?: string;
  success?: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}

export function FormField({ label, error, success, hint, children, className }: FormFieldProps) {
  return (
    <div className={cn("block", className)}>
      <span className="text-sm font-medium text-slate-700">{label}</span>
      <div className="mt-2">{children}</div>
      {error ? (
        <span className="mt-1.5 flex items-start gap-1.5 text-sm text-rose-600">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </span>
      ) : success ? (
        <span className="mt-1.5 flex items-start gap-1.5 text-sm text-emerald-600">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{success}</span>
        </span>
      ) : hint ? (
        <span className="mt-1.5 block text-sm text-slate-500">{hint}</span>
      ) : null}
    </div>
  );
}

export const inputClassName =
  "focus-ring h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-sm transition placeholder:text-slate-400 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400";

export const textareaClassName =
  "focus-ring min-h-32 w-full resize-y rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm transition placeholder:text-slate-400 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400";