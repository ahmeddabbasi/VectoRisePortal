"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";

type IdleWatcher = {
  addEventListener: (name: string, listener: () => void) => void;
  start: (options: { threshold: number }) => Promise<void>;
  userState: string;
  screenState: string;
};

export function PresenceTracker() {
  const activity = useRef(false);
  const source = useRef<"system" | "portal" | "unverified">("portal");
  const screen = useRef("unknown");
  const [detection, setDetection] = useState<"on" | "off" | "unavailable">("unavailable");

  useEffect(() => {
    const mark = () => {
      activity.current = true;
    };
    const events = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    events.forEach((name) => window.addEventListener(name, mark, { passive: true }));

    let detector: IdleWatcher | null = null;
    let stopped = false;

    async function enableDetector() {
      const IdleDetector = (window as unknown as { IdleDetector?: new () => IdleWatcher }).IdleDetector;
      if (!IdleDetector || !navigator.permissions) {
        setDetection("unavailable");
        return;
      }
      try {
        const permission = await navigator.permissions.query({ name: "idle-detection" as PermissionName });
        if (permission.state !== "granted") {
          setDetection("off");
          return;
        }
        detector = new IdleDetector();
        detector.addEventListener("change", () => {
          if (!detector) return;
          screen.current = detector.screenState || "unknown";
          source.current = "system";
        });
        await detector.start({ threshold: 20 * 60 * 1000 });
        source.current = "system";
        setDetection("on");
      } catch {
        setDetection("off");
      }
    }

    async function requestFromClick() {
      const IdleDetector = (window as unknown as { IdleDetector?: { requestPermission?: () => Promise<string> } }).IdleDetector;
      try {
        if (IdleDetector?.requestPermission) await IdleDetector.requestPermission();
      } catch {
        setDetection("off");
      }
      await enableDetector();
    }

    window.addEventListener("portal-request-activity", requestFromClick);
    void enableDetector();

    async function beat(reason: "tick" | "hide" | "leave" = "tick") {
      const hidden = document.visibilityState === "hidden" || !document.hasFocus();
      let reported = source.current;
      let active = activity.current;
      if (reported === "system" && detector) {
        screen.current = detector.screenState || screen.current;
        active = detector.userState === "active" && detector.screenState !== "locked";
      } else if (reported !== "system") {
        reported = hidden || reason === "hide" ? "unverified" : "portal";
        if (reported === "unverified") active = false;
      } else if (screen.current === "locked") {
        active = false;
      }
      activity.current = false;
      const body = {
        activity: active,
        visibility: hidden ? "hidden" : "visible",
        source: reported,
        screen: screen.current,
      };
      try {
        if (reason === "leave" && navigator.sendBeacon) {
          const token = localStorage.getItem("vectorise_auth");
          const raw = token ? JSON.parse(token).token : "";
          if (raw) {
            await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/employee/presence/heartbeat`, {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${raw}` },
              body: JSON.stringify(body),
              keepalive: true,
            });
            return;
          }
        }
        await api.presenceHeartbeat(body);
      } catch {
        // A missed heartbeat is reported by the server as no signal.
      }
    }

    const workerCode = "setInterval(()=>postMessage('tick'),45000)";
    const worker = new Worker(URL.createObjectURL(new Blob([workerCode], { type: "text/javascript" })));
    worker.onmessage = () => {
      if (!stopped) void beat("tick");
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") void beat("hide");
    };
    const onLeave = () => void beat("leave");
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onLeave);
    void beat("tick");

    return () => {
      stopped = true;
      worker.terminate();
      window.removeEventListener("portal-request-activity", requestFromClick);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onLeave);
      events.forEach((name) => window.removeEventListener(name, mark));
    };
  }, []);

  if (detection === "unavailable") return null;
  return (
    <p className="px-4 pt-2 text-xs text-muted-foreground">
      Activity detection: {detection === "on" ? "On (system activity)" : "Off"}
      {detection === "off" ? (
        <button type="button" className="ml-2 underline" onClick={() => window.dispatchEvent(new Event("portal-request-activity"))}>
          Turn on
        </button>
      ) : null}
    </p>
  );
}
