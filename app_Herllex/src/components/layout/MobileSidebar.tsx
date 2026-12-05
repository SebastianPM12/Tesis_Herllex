import { useEffect, useRef } from "react";
import { Sidebar, type SidebarItem } from "./Sidebar";

interface MobileSidebarProps {
  items: SidebarItem[];
  bottomLabel: string;
  bottomTo: string;
  onClose: () => void;
}

export function MobileSidebar({ items, bottomLabel, bottomTo, onClose }: MobileSidebarProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.querySelector<HTMLButtonElement>('button[aria-label="Cerrar menu"]')?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusable = Array.from(panelRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled])',
      ));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !panelRef.current.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !panelRef.current.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    const desktop = window.matchMedia("(min-width: 1024px)");
    const handleDesktop = () => { if (desktop.matches) onCloseRef.current(); };
    document.addEventListener("keydown", handleKeyDown);
    desktop.addEventListener("change", handleDesktop);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      desktop.removeEventListener("change", handleDesktop);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-40 lg:hidden">
      <button className="absolute inset-0 bg-slate-950/40" type="button" tabIndex={-1} aria-hidden="true" onClick={onClose} />
      <div ref={panelRef} className="relative h-full w-fit max-w-full" role="dialog" aria-modal="true" aria-label="Menú de navegación">
        <Sidebar items={items} bottomLabel={bottomLabel} bottomTo={bottomTo} onClose={onClose} />
      </div>
    </div>
  );
}
