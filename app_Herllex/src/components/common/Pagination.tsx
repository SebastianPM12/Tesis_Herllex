import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./Button";

interface PaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}

export function Pagination({ page, totalPages, totalItems, pageSize, onPageChange }: PaginationProps) {
  const start = totalItems === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, totalItems);

  return (
    <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-4 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
      <span>
        Mostrando {start}-{end} de {totalItems}
      </span>
      <div className="flex items-center gap-2">
        <Button
          aria-label="Pagina anterior"
          icon={<ChevronLeft className="h-4 w-4" />}
          onClick={() => onPageChange(Math.max(1, page - 1))}
          size="icon"
          type="button"
          variant="secondary"
          disabled={page <= 1}
        />
        <span className="min-w-24 text-center font-medium text-slate-700">
          {page} / {Math.max(totalPages, 1)}
        </span>
        <Button
          aria-label="Pagina siguiente"
          icon={<ChevronRight className="h-4 w-4" />}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          size="icon"
          type="button"
          variant="secondary"
          disabled={page >= totalPages}
        />
      </div>
    </div>
  );
}

