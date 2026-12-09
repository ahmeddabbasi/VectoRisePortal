"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";

export function PresenceTracker() {
  const activity = useRef(false);
  const [notice, setNotice] = useState<string | null>(null);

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
        const snapshot = await api.presenceHeartbeat({
          activity: active,
          visibility: document.visibilityState === "hidden" ? "hidden" : "visible",
        });
        if (snapshot && snapshot.acknowledged === false) setNotice(snapshot.notice);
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

  if (!notice) return null;
  return (
    <div className="mx-4 mt-4 rounded-2xl border border-[#cfdce7] bg-white p-4 sm:mx-5 md:mx-10 lg:mx-12" role="dialog" aria-labelledby="presence-notice-title">
      <h2 id="presence-notice-title" className="font-display text-lg">What this portal tracks</h2>
      <p className="mt-2 text-sm text-muted-foreground">{notice}</p>
      <button
        type="button"
        className="btn-primary mt-3"
        onClick={() => {
          api.acknowledgePresence().then(() => setNotice(null)).catch(() => undefined);
        }}
      >
        I understand
      </button>
    </div>
  );
}
