"use client";

import { useEffect, useState } from "react";
import { AttendanceEvaluation } from "@/components/AttendanceEvaluation";
import { KpiGrid } from "@/components/KpiGrid";
import { DataTable } from "@/components/DataTable";
import { PageHeader } from "@/components/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { RecordCheckout, type CorrectionRecord } from "@/components/RecordCheckout";
import { StatusBadge } from "@/components/StatusBadge";
import { formatPktTime } from "@/lib/time";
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
  const openCheckouts = records.filter((row) => row.check_in_at && !row.check_out_at);
  const [editing, setEditing] = useState<CorrectionRecord | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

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
    const name = editing?.employee_name || "The employee";
    const day = editing?.work_date || "that day";
    setSaved(`${name} now has a check-out for ${day} and can check in again.`);
    setEditing(null);
  }

  if (!data && loading) return <PageSkeleton />;

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Admin" title="Attendance Oversight" description="Monitor check-ins, correct records, and review daily attendance." />
      {openCheckouts.length ? (
        <section className="card space-y-3 p-6">
          <h2 className="font-display text-lg">Open check-outs</h2>
          <p className="text-sm text-muted-foreground">These days have a check-in and no check-out. The employee cannot check in again until a check-out is recorded.</p>
          <ul className="space-y-2">
            {openCheckouts.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#cfdce7] px-3 py-2">
                <span className="text-sm">
                  <span className="font-medium">{row.employee_name || `Employee ${row.employee_id}`}</span>
                  <span className="text-muted-foreground"> · {row.work_date}{row.scheduled_label ? ` · ${row.scheduled_label}` : ""}</span>
                </span>
                <button type="button" className="btn-secondary" onClick={() => { setSaved(null); setEditing(row); }}>Correct</button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {saved ? <p className="text-sm text-muted-foreground" role="status">{saved}</p> : null}
      {editing ? <RecordCheckout record={editing} onSaved={afterSave} onCancel={() => setEditing(null)} /> : null}
      <AttendanceEvaluation canCorrect />
      {summary ? (
        <KpiGrid items={[
          { label: "Present", value: summary.present },
          { label: "Absent", value: summary.absent },
          { label: "Late", value: summary.late },
          { label: "Missing Checkout", value: summary.missing_checkout },
        ]} />
      ) : null}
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
            {records.map((row) => (
              <tr key={row.id} className="table-row">
                <td className="px-4 py-3">{row.work_date}</td>
                <td className="px-4 py-3">{row.employee_name || `#${row.employee_id}`}</td>
                <td className="px-4 py-3">{row.check_in_at ? formatPktTime(row.check_in_at) : "—"}</td>
                <td className="px-4 py-3">{row.check_out_at ? formatPktTime(row.check_out_at) : "—"}</td>
                <td className="px-4 py-3">{row.hours_label || "—"}</td>
                <td className="px-4 py-3"><StatusBadge status={row.status} /></td>
                <td className="px-4 py-3">
                  <button type="button" className="tap-target text-xs text-brand" onClick={() => { setSaved(null); setEditing(row); }}>Correct</button>
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
    </div>
  );
}
