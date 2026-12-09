"use client";

import { useEffect, useRef } from "react";
import { api } from "@/lib/api";

export function PresenceTracker() {
  const activity = useRef(false);

  useEffect(() => {
    const mark = () => {
      activity.current = true;
    };
    const events = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    events.forEach((name) => window.addEventListener(name, mark, { passive: true }));
    let stopped = false;
    async function beat() {
      const active = activity.current;
      activity.current = false;
      try {
        await api.presenceHeartbeat({
          activity: active,
          visibility: document.visibilityState === "hidden" ? "hidden" : "visible",
        });
      } catch {
        // A missed heartbeat is reported by the server as no signal. Do not invent a time.
      }
    }
    const timer = window.setInterval(() => {
      if (!stopped) void beat();
    }, 45000);
    void beat();
    return () => {
      stopped = true;
      window.clearInterval(timer);
      events.forEach((name) => window.removeEventListener(name, mark));
    };
  }, []);

  return null;
}
