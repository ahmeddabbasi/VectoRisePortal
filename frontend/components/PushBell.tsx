"use client";

import { Bell } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePush } from "@/components/PushExperience";
import { cn } from "@/lib/cn";

const LABELS: Record<string, string> = {
  ENABLED: "Notifications on. Open options for this device",
  CAN_ENABLE: "Enable notifications",
  DENIED: "Notifications blocked. Show how to allow them",
  NEEDS_INSTALL_IOS: "Install the portal to get notifications",
  IOS_TOO_OLD: "Notifications need a newer iPhone system",
  IN_APP_BROWSER: "Open the portal in your browser to get notifications",
  UNSUPPORTED: "Notifications are not available in this browser",
};

export function PushBell() {
  const push = usePush();
  const [menu, setMenu] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    function onPointer(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setMenu(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenu(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  async function onClick() {
    if (!push.ready || !push.state) return;
    if (push.state === "ENABLED") {
      setMenu((open) => !open);
      return;
    }
    if (push.state === "CAN_ENABLE") {
      await push.enable();
      return;
    }
    push.showGuide();
  }

  const on = push.state === "ENABLED";
  const blocked = push.state === "DENIED";
  const emphasize = push.state === "CAN_ENABLE" || push.state === "NEEDS_INSTALL_IOS";

  return (
    <div ref={rootRef} className="relative h-11 w-11 shrink-0">
      <button
        type="button"
        onClick={onClick}
        disabled={!push.ready}
        aria-busy={!push.ready}
        aria-pressed={on}
        aria-expanded={on ? menu : undefined}
        aria-label={push.state ? LABELS[push.state] : "Notifications"}
        title={push.state ? LABELS[push.state] : "Notifications"}
        className={cn(
          "flex h-11 w-11 items-center justify-center rounded-full border shadow-nav backdrop-blur-2xl transition-colors",
          on || blocked
            ? "border-[#0f1c2e]/12 bg-[#0f1c2e] text-white"
            : emphasize
              ? "border-[#b6e23a] bg-white text-[#0f1c2e]"
              : "border-[#0f1c2e]/12 bg-white text-[#0f1c2e]",
        )}
      >
        <Bell size={18} strokeWidth={2} />
        <span className="sr-only">{emphasize ? "Enable" : on ? "On" : blocked ? "Blocked" : "Notifications"}</span>
        {on ? <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#b6e23a]" aria-hidden="true" /> : null}
        {blocked ? <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#e8a317]" aria-hidden="true" /> : null}
      </button>
      {menu && on ? (
        <div className="absolute right-0 top-12 z-50 w-56 rounded-2xl border border-[#0f1c2e]/10 bg-white p-2 shadow-nav" role="menu">
          <button type="button" className="btn-secondary w-full" role="menuitem" onClick={() => { setMenu(false); push.sendTest(); }}>Send a test</button>
          <button type="button" className="btn-secondary mt-2 w-full" role="menuitem" onClick={() => { setMenu(false); push.disable(); }}>Turn off on this device</button>
          {push.canInstall ? <button type="button" className="btn-secondary mt-2 w-full" role="menuitem" onClick={() => { setMenu(false); push.installApp(); }}>Install app</button> : null}
        </div>
      ) : null}
    </div>
  );
}
