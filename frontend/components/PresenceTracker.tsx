"use client";

import { useEffect, useRef } from "react";
import { api } from "@/lib/api";

export function PresenceTracker() {
  const interacted = useRef(false);

  useEffect(() => {
    const mark = () => {
      interacted.current = true;
    };
    const events = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    events.forEach((name) => window.addEventListener(name, mark, { passive: true }));

    let stopped = false;

    async function publish(snapshot: any) {
      window.dispatchEvent(new CustomEvent("presence-snapshot", { detail: snapshot }));
    }

    async function tick(sendEngagement: boolean) {
      const visible = document.visibilityState === "visible";
      const focused = document.hasFocus();
      const didInteract = interacted.current;
      if (sendEngagement && visible && focused && didInteract) {
        interacted.current = false;
        try {
          publish(await api.presenceEngage({ visible: true, focused: true, interacted: true }));
          return;
        } catch {
          interacted.current = true;
        }
      }
      try {
        publish(await api.presenceNow());
      } catch {
        // The server still counts the visit window if this request does not arrive.
      }
    }

    const timer = window.setInterval(() => {
      if (!stopped) void tick(true);
    }, 60000);
    const onFocus = () => {
      if (!stopped) void tick(true);
    };
    window.addEventListener("focus", onFocus);
    void tick(false);

    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      events.forEach((name) => window.removeEventListener(name, mark));
    };
  }, []);

  return null;
}
