"use client";

import { usePush } from "@/components/PushExperience";
import { formatPkt } from "@/lib/time";

const STATUS: Record<string, string> = {
  ENABLED: "On for this device",
  CAN_ENABLE: "Off for this device",
  DENIED: "Blocked in this browser",
  NEEDS_INSTALL_IOS: "Add VectoRise to your Home Screen first",
  IOS_TOO_OLD: "This iPhone needs iOS 16.4 or newer",
  IN_APP_BROWSER: "Open the portal in Safari or Chrome first",
  UNSUPPORTED: "Not available in this browser",
};

export function PushPrompt({ settings = false }: { settings?: boolean }) {
  const push = usePush();
  if (!settings) return null;

  const status = push.state ? STATUS[push.state] : "Checking this device...";

  return (
    <section className="card space-y-4 p-6" aria-labelledby="notification-settings">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 id="notification-settings" className="font-display text-lg">Notifications</h2>
          <p className="mt-1 text-sm text-muted-foreground">{status}</p>
        </div>
        {push.state === "ENABLED" ? (
          <button type="button" className="btn-secondary shrink-0" onClick={push.disable}>Turn off on this device</button>
        ) : null}
        {push.state === "CAN_ENABLE" ? (
          <button type="button" className="btn-primary shrink-0" onClick={push.enable}>Enable notifications</button>
        ) : null}
        {push.state === "DENIED" ? (
          <button type="button" className="btn-secondary shrink-0" onClick={push.showGuide}>How to turn them on</button>
        ) : null}
        {push.state === "NEEDS_INSTALL_IOS" || push.state === "IN_APP_BROWSER" || push.state === "IOS_TOO_OLD" || push.state === "UNSUPPORTED" ? (
          <button type="button" className="btn-secondary shrink-0" onClick={push.showGuide}>Show what to do</button>
        ) : null}
      </div>
      {push.note ? <p className="text-sm text-muted-foreground" role="status">{push.note}</p> : null}
      <div>
        <h3 className="text-sm font-medium">This account</h3>
        {push.devicesNote ? <p className="mt-2 text-sm text-muted-foreground">{push.devicesNote}</p> : null}
        {!push.devicesNote && push.devices.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No devices are saved yet.</p> : null}
        {push.devices.length > 0 ? (
          <ul className="mt-3 divide-y divide-[#0f1c2e]/10">
            {push.devices.map((device) => (
              <li key={device.id} className="flex flex-wrap items-baseline justify-between gap-2 py-3 text-sm">
                <span>{device.device_label || "Saved device"}{device.endpoint === push.endpoint ? " · This device" : ""}</span>
                <span className="text-muted-foreground">{device.platform || "—"} · Last used {formatPkt(device.last_used_at)}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}
