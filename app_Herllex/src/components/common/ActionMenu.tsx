import { EllipsisVertical } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "../../utils/classNames";

export interface ActionMenuItem {
  label: string;
  icon?: ReactNode;
  tone?: "default" | "danger";
  disabled?: boolean;
  onSelect: () => void;
}

interface ActionMenuProps {
  items: ActionMenuItem[];
  label?: string;
  align?: "left" | "right";
}

const menuWidth = 192;
const viewportGap = 8;

export function ActionMenu({ items, label = "Abrir acciones", align = "right" }: ActionMenuProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: viewportGap, left: viewportGap, maxHeight: 320 });

  useLayoutEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;

      const availableHeight = Math.max(120, window.innerHeight - viewportGap * 2);
      const preferredHeight = Math.min(menuRef.current?.offsetHeight ?? items.length * 40 + 8, availableHeight, 320);
      const belowTop = rect.bottom + viewportGap;
      const aboveTop = rect.top - preferredHeight - viewportGap;
      const hasRoomBelow = window.innerHeight - rect.bottom >= preferredHeight + viewportGap;
      const rawTop = hasRoomBelow ? belowTop : aboveTop;
      const rawLeft = align === "right" ? rect.right - menuWidth : rect.left;

      setPosition({
        top: Math.min(Math.max(viewportGap, rawTop), window.innerHeight - preferredHeight - viewportGap),
        left: Math.min(Math.max(viewportGap, rawLeft), window.innerWidth - menuWidth - viewportGap),
        maxHeight: preferredHeight,
      });
    };

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!containerRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
        return;
      }
      if (!menuRef.current?.contains(event.target as Node) || !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
      const options = Array.from(menuRef.current.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])'));
      if (!options.length) return;
      event.preventDefault();
      const index = options.indexOf(event.target as HTMLButtonElement);
      const next = event.key === "Home" ? 0 : event.key === "End" ? options.length - 1
        : event.key === "ArrowDown" ? (index + 1) % options.length : (index - 1 + options.length) % options.length;
      options[next].focus();
    };

    updatePosition();
    menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not([disabled])')?.focus();
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [align, items.length, open]);

  return (
    <div ref={containerRef} className="relative inline-flex">
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-controls={menuId}
        aria-expanded={open}
        disabled={items.length === 0}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => { if (event.key === "ArrowDown") { event.preventDefault(); setOpen(true); } }}
        className="focus-ring inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <EllipsisVertical className="h-4 w-4" />
      </button>

      {open ? (
        <div
          ref={menuRef}
          id={menuId}
          className="fixed z-[90] overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 text-sm shadow-xl"
          role="menu"
          style={{ top: position.top, left: position.left, width: menuWidth, maxHeight: position.maxHeight }}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                if (item.disabled) return;
                item.onSelect();
                setOpen(false);
                buttonRef.current?.focus();
              }}
              className={cn(
                "flex w-full items-center gap-2 px-3 py-2 text-left transition disabled:cursor-not-allowed disabled:opacity-50",
                item.tone === "danger" ? "text-rose-700 hover:bg-rose-50" : "text-slate-700 hover:bg-slate-50 hover:text-slate-950",
              )}
            >
              {item.icon ? <span className="shrink-0">{item.icon}</span> : null}
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
