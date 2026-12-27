import { useEffect } from "react";
import { ticketsChangedEvent } from "../services/api";

export function useTicketDataRefresh(load: () => void, pollMilliseconds?: number, listenToMutations = true) {
  useEffect(() => {
    if (listenToMutations) window.addEventListener(ticketsChangedEvent, load);
    const timer = pollMilliseconds ? window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, pollMilliseconds) : undefined;
    return () => {
      if (listenToMutations) window.removeEventListener(ticketsChangedEvent, load);
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, [load, pollMilliseconds, listenToMutations]);
}
