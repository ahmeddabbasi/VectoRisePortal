"use client";

import { useEffect, useState } from "react";

const STATUS: Record<string, string> = {
  working: "● Working",
  idle: "◐ Idle",
  on_break: "– On break",
  no_signal: "? No signal",
  unverified: "○ Unverified",
  checked_out: "○ Checked out",
  not_working: "○ Not working",
};

const SOURCE: Record<string, string> = {
  system: "system activity",
  portal: "portal activity",
  unverified: "unverified",
};

function clock(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const rest = safe % 60;
  return `${hours}:${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

export function WorkClock({ presence }: { presence: any }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  if (!presence) return null;
  const anchor = presence.anchor_at ? Date.parse(presence.anchor_at) : now;
  const elapsed = Math.max(0, Math.floor((now - anchor) / 1000));
  const unverifiedLive = (presence.unverified_seconds || 0) + (presence.status === "unverified" ? elapsed : 0);
  const unverifiedCounted = Math.min(unverifiedLive, presence.unverified_cap_seconds || unverifiedLive);
  const worked = presence.worked_seconds + (presence.status === "working" ? elapsed : 0) + unverifiedCounted;
  const idle = presence.idle_seconds + (presence.status === "idle" ? elapsed : 0);
  const brk = presence.break_seconds + (presence.status === "on_break" ? elapsed : 0);
  const scheduled = presence.scheduled_seconds || 0;
  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-4">
      <div>
        <p className="text-xs text-muted-foreground">Status</p>
        <p className="font-medium">{STATUS[presence.status] || presence.status}</p>
        {presence.activity_source ? <p className="text-xs text-muted-foreground">Source: {SOURCE[presence.activity_source] || presence.activity_source}</p> : null}
        {unverifiedLive > 0 ? <p className="text-xs text-muted-foreground">Unverified {clock(unverifiedLive)}{unverifiedLive > unverifiedCounted ? " · extra time pending review" : ""}</p> : null}
      </div>
      <div>
        <p className="text-xs text-muted-foreground">Worked today</p>
        <p className="font-display text-2xl tabular-nums">{clock(worked)}</p>
      </div>
      <div>
        <p className="text-xs text-muted-foreground">{presence.status === "on_break" ? "Break" : "Idle"}</p>
        <p className="font-display text-2xl tabular-nums">{clock(presence.status === "on_break" ? brk : idle)}</p>
      </div>
      <div>
        <p className="text-xs text-muted-foreground">Scheduled</p>
        <p className="font-medium tabular-nums">{clock(scheduled)}</p>
        <p className="text-xs text-muted-foreground">Break left {clock(Math.max(0, (presence.break_remaining_seconds || 0) - (presence.status === "on_break" ? elapsed : 0)))}</p>
      </div>
    </div>
  );
}
