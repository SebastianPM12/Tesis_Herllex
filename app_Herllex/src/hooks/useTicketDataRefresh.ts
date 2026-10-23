import { useEffect } from "react";
import { ticketsChangedEvent } from "../services/api";

export function useTicketDataRefresh(load: () => void, pollMilliseconds?: number, listenToMutations = true) {
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    if (listenToMutations) window.addEventListener(ticketsChangedEvent, load);
    document.addEventListener("visibilitychange", onVisible);
    const timer = pollMilliseconds ? window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, pollMilliseconds) : undefined;
    return () => {
      if (listenToMutations) window.removeEventListener(ticketsChangedEvent, load);
      document.removeEventListener("visibilitychange", onVisible);
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, [load, pollMilliseconds, listenToMutations]);
}
