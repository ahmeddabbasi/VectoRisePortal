"use client";

import { useEffect, useState } from "react";

const STATUS: Record<string, string> = {
  working: "● Working",
  idle: "◐ Idle",
  on_break: "– On break",
  checked_out: "○ Checked out",
  not_working: "○ Not working",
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
  const due = Math.max(0, (presence.next_visit_seconds || 0) - (presence.status === "working" ? elapsed : 0));
  const workingNow = presence.status === "working" && due > 0;
  const idleNow = presence.status === "idle" || (presence.status === "working" && due === 0);
  const worked = presence.worked_seconds + (workingNow ? elapsed : 0);
  const idle = presence.idle_seconds + (presence.status === "idle" ? elapsed : 0) + (presence.status === "working" && due === 0 ? elapsed - (presence.next_visit_seconds || 0) : 0);
  const brk = presence.break_seconds + (presence.status === "on_break" ? elapsed : 0);
  const status = presence.status === "on_break" ? "on_break" : idleNow ? "idle" : presence.status;
  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-4">
      <div>
        <p className="text-xs text-muted-foreground">Status</p>
        <p className="font-medium">{STATUS[status] || status}</p>
        {presence.legacy_seconds > 0 ? <p className="text-xs text-muted-foreground">Legacy method {clock(presence.legacy_seconds)}</p> : null}
      </div>
      <div>
        <p className="text-xs text-muted-foreground">Worked today</p>
        <p className="font-display text-2xl tabular-nums">{clock(worked)}</p>
      </div>
      <div>
        <p className="text-xs text-muted-foreground">{status === "on_break" ? "Break" : "Idle"}</p>
        <p className="font-display text-2xl tabular-nums">{clock(status === "on_break" ? brk : idle)}</p>
      </div>
      <div>
        <p className="text-xs text-muted-foreground">Scheduled</p>
        <p className="font-medium tabular-nums">{clock(presence.scheduled_seconds || 0)}</p>
        <p className="text-xs text-muted-foreground">Break left {clock(Math.max(0, (presence.break_remaining_seconds || 0) - (status === "on_break" ? elapsed : 0)))}</p>
      </div>
    </div>
  );
}
