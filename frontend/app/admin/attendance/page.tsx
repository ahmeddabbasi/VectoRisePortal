"use client";

import { Fragment, useEffect, useState } from "react";
import { AttendanceEvaluation } from "@/components/AttendanceEvaluation";
import { KpiGrid } from "@/components/KpiGrid";
import { DataTable } from "@/components/DataTable";
import { PageHeader } from "@/components/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { RecordCheckout, type CorrectionRecord } from "@/components/RecordCheckout";
import { StatusBadge } from "@/components/StatusBadge";
import { formatPktTime, formatPktTimeOnShift } from "@/lib/time";
import { api } from "@/lib/api";
import { useApiQuery } from "@/lib/useApiQuery";

export default function AdminAttendancePage() {
  const { data, loading, setData } = useApiQuery(
    () => Promise.all([api.hrmAttendance(), api.hrmAttendanceList()]).then(([summary, records]) => ({ summary, records })),
    () => {
      const summary = api.getCached<any>("/api/hrm/attendance/summary");
      const records = api.getCached<any[]>("/api/hrm/attendance");
      return summary && records ? { summary, records } : null;
    },
  );
  const summary = data?.summary;
  const records = data?.records ?? [];
  const [lateOnly, setLateOnly] = useState(false);
  const [editing, setEditing] = useState<{ source: "open" | "table"; record: CorrectionRecord } | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const openCheckouts = records.filter((row) => row.check_in_at && !row.check_out_at);
  const lateCheckouts = records.filter((row) => row.late_checkout);
  const shown = lateOnly ? lateCheckouts : records;

  useEffect(() => {
    const refresh = () => {
      Promise.all([api.hrmAttendance(), api.hrmAttendanceList()])
        .then(([summary, records]) => setData({ summary, records }))
        .catch(() => undefined);
    };
    window.addEventListener("attendance-corrected", refresh);
    return () => window.removeEventListener("attendance-corrected", refresh);
  }, [setData]);

  function afterSave() {
    const record = editing?.record;
    const name = record?.employee_name || "The employee";
    const day = record?.work_date || "that day";
    const blocked = Boolean(record?.check_in_at && !record?.check_out_at);
    setSaved(blocked ? `${name} now has a check-out for ${day} and can check in again.` : `Attendance for ${name} on ${day} was updated.`);
    setEditing(null);
  }

  if (!data && loading) return <PageSkeleton />;

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Admin" title="Attendance Oversight" description="Monitor check-ins, correct records, and review daily attendance." />
      {openCheckouts.length ? (
        <section className="card space-y-3 p-6">
          <h2 className="font-display text-lg">Open check-outs</h2>
          <p className="text-sm text-muted-foreground">These days have a check-in and no check-out. The employee sees Check out until this is closed.</p>
          <ul className="space-y-2">
            {openCheckouts.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#cfdce7] px-3 py-2">
                <span className="text-sm">
                  <span className="font-medium">{row.employee_name || `Employee ${row.employee_id}`}</span>
                  <span className="text-muted-foreground"> · {row.work_date}{row.scheduled_label ? ` · ${row.scheduled_label}` : ""}</span>
                </span>
                <button type="button" className="btn-secondary" onClick={() => { setSaved(null); setEditing({ source: "open", record: row }); }}>Correct</button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {saved ? <p className="text-sm text-muted-foreground" role="status">{saved}</p> : null}
      {editing?.source === "open" ? <RecordCheckout key={editing.record.id} record={editing.record} onSaved={afterSave} onCancel={() => setEditing(null)} /> : null}
      <AttendanceEvaluation canCorrect />
      {summary ? (
        <KpiGrid items={[
          { label: "Present", value: summary.present },
          { label: "Absent", value: summary.absent },
          { label: "Late", value: summary.late },
          { label: "Missing Checkout", value: summary.missing_checkout },
        ]} />
      ) : null}
      <div className="flex items-center gap-3">
        <button type="button" className="btn-secondary" aria-pressed={lateOnly} onClick={() => setLateOnly((current) => !current)}>
          Late check-outs {lateCheckouts.length ? `(${lateCheckouts.length})` : ""}
        </button>
      </div>
      <DataTable>
          <thead className="table-head">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Check-in (PKT)</th>
              <th className="px-4 py-3">Check-out (PKT)</th>
              <th className="px-4 py-3">Hours</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <Fragment key={row.id}>
                <tr className="table-row">
                  <td className="px-4 py-3">{row.work_date}</td>
                  <td className="px-4 py-3">{row.employee_name || `#${row.employee_id}`}</td>
                  <td className="px-4 py-3">{row.check_in_at ? formatPktTime(row.check_in_at) : "—"}</td>
                  <td className="px-4 py-3">{row.check_out_at ? formatPktTimeOnShift(row.check_out_at, row.work_date) : "—"}</td>
                  <td className="px-4 py-3">{row.hours_label || "—"}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={row.status} />
                    {row.late_checkout ? <span className="ml-2 text-xs">Late check-out{row.review_status ? ` · ${row.review_status}` : ""}{row.unverified_minutes ? ` · ${row.unverified_minutes} min pending review` : ""}</span> : null}
                    {row.late_checkout && row.review_status === "pending" ? (
                      <button
                        type="button"
                        className="ml-2 text-xs text-brand"
                        onClick={async () => {
                          const reason = window.prompt("Reason for accepting the extra time");
                          if (!reason || !reason.trim()) return;
                          await api.reviewLateCheckout(row.id, { action: "accept", reason: reason.trim() });
                          window.dispatchEvent(new Event("attendance-corrected"));
                        }}
                      >
                        Accept extra
                      </button>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      className="tap-target text-xs text-brand"
                      aria-pressed={editing?.source === "table" && editing.record.id === row.id}
                      onClick={() => {
                        setSaved(null);
                        setEditing(editing?.source === "table" && editing.record.id === row.id ? null : { source: "table", record: row });
                      }}
                    >
                      Correct
                    </button>
                  </td>
                </tr>
                {editing?.source === "table" && editing.record.id === row.id ? (
                  <tr>
                    <td colSpan={7} className="bg-[#f4f8fb] px-4 py-3">
                      <RecordCheckout key={row.id} record={row} onSaved={afterSave} onCancel={() => setEditing(null)} />
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            ))}
          </tbody>
        </DataTable>
    </div>
  );
}
