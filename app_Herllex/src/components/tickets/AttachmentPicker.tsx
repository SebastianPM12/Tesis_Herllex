import { FileText, Paperclip, X } from "lucide-react";
import { useId } from "react";
import { Button } from "../common/Button";

export const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024;
const allowedExtensions = ["png", "jpg", "jpeg", "pdf", "txt", "log", "doc", "docx", "xls", "xlsx"];

export function AttachmentPicker({
  files,
  onChange,
  onError,
  disabled = false,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  onError: (message: string | null) => void;
  disabled?: boolean;
}) {
  const inputId = useId();

  const addFiles = (selected: File[]) => {
    if (files.length + selected.length > 10) {
      onError("Puedes adjuntar como maximo 10 archivos.");
      return;
    }
    const invalidType = selected.find((file) => !allowedExtensions.includes(file.name.split(".").pop()?.toLowerCase() ?? ""));
    if (invalidType) {
      onError(`El formato de ${invalidType.name} no esta permitido.`);
      return;
    }
    const oversized = selected.find((file) => file.size > MAX_ATTACHMENT_SIZE);
    if (oversized) {
      onError(`${oversized.name} supera el limite de 10 MB.`);
      return;
    }
    onError(null);
    onChange([...files, ...selected]);
  };

  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-900">Evidencias</p>
          <p className="mt-1 text-xs text-slate-500">PNG, JPG, PDF, TXT, LOG, Word o Excel. Maximo 10 MB.</p>
        </div>
        <label
          htmlFor={inputId}
          className="focus-ring inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
        >
          <Paperclip className="h-4 w-4" />
          Seleccionar
        </label>
        <input
          id={inputId}
          className="sr-only"
          type="file"
          multiple
          disabled={disabled}
          accept=".png,.jpg,.jpeg,.pdf,.txt,.log,.doc,.docx,.xls,.xlsx"
          onChange={(event) => {
            addFiles(Array.from(event.target.files ?? []));
            event.target.value = "";
          }}
        />
      </div>
      {files.length > 0 ? (
        <ul className="mt-3 divide-y divide-slate-200 border-t border-slate-200">
          {files.map((file, index) => (
            <li key={`${file.name}-${file.size}-${index}`} className="flex min-w-0 items-center gap-3 py-2">
              <FileText className="h-4 w-4 shrink-0 text-slate-500" />
              <span className="min-w-0 flex-1 truncate text-sm text-slate-700">{file.name}</span>
              <span className="text-xs text-slate-500">{formatBytes(file.size)}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Quitar ${file.name}`}
                title="Quitar archivo"
                icon={<X className="h-4 w-4" />}
                onClick={() => onChange(files.filter((_, fileIndex) => fileIndex !== index))}
              />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function formatBytes(value: number) {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}
