"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { parseInstant } from "@/lib/time";

const STATUSES = ["on_time", "late", "early", "absent", "incomplete", "on_leave", "unscheduled"];

export type CorrectionRecord = {
  id: number;
  employee_name?: string | null;
  work_date: string;
  check_in_at?: string | null;
  check_out_at?: string | null;
  scheduled_end_time?: string | null;
  scheduled_label?: string | null;
  shift?: string | null;
  status?: string | null;
};

function clock(value: string | null | undefined) {
  const date = parseInstant(value || null);
  if (!date) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Karachi",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  let hour = parts.find((part) => part.type === "hour")?.value || "00";
  const minute = parts.find((part) => part.type === "minute")?.value || "00";
  if (hour === "24") hour = "00";
  return `${hour.padStart(2, "0")}:${minute.padStart(2, "0")}`;
}

function shiftClock(record: CorrectionRecord, which: "start" | "end") {
  if (which === "end" && record.scheduled_end_time && /^\d{2}:\d{2}/.test(record.scheduled_end_time)) {
    return record.scheduled_end_time.slice(0, 5);
  }
  const match = (record.shift || "").match(/(\d{2}:\d{2}).*?(\d{2}:\d{2})/);
  if (match) return which === "start" ? match[1] : match[2];
  return which === "start" ? "09:00" : "17:00";
}

function knownStatus(status: string | null | undefined) {
  return STATUSES.includes(status || "") ? status! : "incomplete";
}

export function RecordCheckout({
  record,
  onSaved,
  onCancel,
}: {
  record: CorrectionRecord;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const missing = Boolean(record.check_in_at && !record.check_out_at);
  const panel = useRef<HTMLDivElement>(null);
  const [checkIn, setCheckIn] = useState(clock(record.check_in_at));
  const [checkOut, setCheckOut] = useState(record.check_out_at ? clock(record.check_out_at) : missing ? shiftClock(record, "end") : "");
  const [status, setStatus] = useState(knownStatus(record.status));
  const [statusTouched, setStatusTouched] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    panel.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [record.id]);

  async function save() {
    const trimmed = reason.trim();
    if (!trimmed) {
      setError("A reason is required.");
      return;
    }
    const inOk = /^\d{2}:\d{2}$/.test(checkIn);
    const outOk = /^\d{2}:\d{2}$/.test(checkOut);
    if (inOk !== outOk) {
      setError(inOk ? "Enter a check-out time." : "Enter a check-in time.");
      return;
    }
    if (inOk && outOk && checkOut <= checkIn) {
      setError("Check-out must be after check-in.");
      return;
    }
    const derive = inOk && outOk && !statusTouched && (status === "incomplete" || status === "absent");
    setBusy(true);
    setError(null);
    try {
      await api.correctAttendance(record.id, {
        check_in_at: inOk ? `${record.work_date}T${checkIn}:00+05:00` : null,
        check_out_at: outOk ? `${record.work_date}T${checkOut}:00+05:00` : null,
        status: derive ? null : status,
        reason: trimmed,
      });
      window.dispatchEvent(new Event("attendance-corrected"));
      onSaved();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "The correction was not saved");
    } finally {
      setBusy(false);
    }
  }

  const schedule = record.scheduled_label || (record.shift ? `Shift ${record.shift}` : "");

  return (
    <div ref={panel} className="card space-y-4 p-6">
      <h2 className="font-display text-lg">Correct attendance — {record.employee_name || "Employee"}</h2>
      <p className="text-sm text-muted-foreground">
        {[record.work_date, schedule].filter(Boolean).join(" · ")}. Times are Pakistan time.
      </p>
      {missing ? (
        <p className="text-sm text-red-700">
          {record.work_date} has no check-out, so this employee cannot check in until one is recorded.
        </p>
      ) : null}
      <div className="grid gap-3 md:grid-cols-2">
        <label className="text-sm">Check-in
          <input className="input mt-1" type="time" value={checkIn} onChange={(event) => setCheckIn(event.target.value)} />
        </label>
        <label className="text-sm">Check-out
          <input className="input mt-1" type="time" value={checkOut} onChange={(event) => setCheckOut(event.target.value)} />
        </label>
      </div>
      <p className="text-sm text-muted-foreground">Enter both times to record the day. Leave both blank to change only the status.</p>
      <label className="block text-sm">Status
        <select
          className="input mt-1"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setStatusTouched(true);
          }}
        >
          {STATUSES.map((item) => <option key={item} value={item}>{item.replaceAll("_", " ")}</option>)}
        </select>
      </label>
      <label className="block text-sm">Reason
        <textarea className="input mt-1 min-h-20 w-full" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Why this record is being corrected" />
      </label>
      {error ? <p className="text-sm text-red-700" role="alert">{error}</p> : null}
      <div className="flex gap-2">
        <button type="button" className="btn-primary" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save correction"}</button>
        <button type="button" className="btn-secondary" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </div>
  );
}
