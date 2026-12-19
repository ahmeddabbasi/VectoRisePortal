"use client";

import { AttendanceEvaluation } from "@/components/AttendanceEvaluation";
import { DataTable } from "@/components/DataTable";
import { useAuth } from "@/contexts/AuthContext";
import { PageHeader } from "@/components/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/api";
import { useCachedQuery } from "@/lib/useApiQuery";
import { formatPktTime, formatPktTimeOnShift } from "@/lib/time";

export default function EmployeeAttendancePage() {
  const { user } = useAuth();
  const { data: records, loading } = useCachedQuery(
    "/api/employee/attendance",
    () => api.employeeAttendance(),
  );

  if (!records && loading) return <PageSkeleton />;

  const rows = records ?? [];

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Employee" title="Attendance & Timesheet" description="Your check-in history and working sessions." />
      <AttendanceEvaluation />
      {user?.leads_team ? (
        <section className="space-y-3">
          <h2 className="font-display text-lg">Team attendance</h2>
          <AttendanceEvaluation team />
        </section>
      ) : null}
      <DataTable minWidth="32rem">
          <thead className="table-head">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Check-in (PKT)</th>
              <th className="px-4 py-3">Check-out (PKT)</th>
              <th className="px-4 py-3">Hours</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="table-row">
                <td className="px-4 py-3">{r.work_date}</td>
                <td className="px-4 py-3">{r.check_in_at ? formatPktTime(r.check_in_at) : "—"}</td>
                <td className="px-4 py-3">{r.check_out_at ? formatPktTimeOnShift(r.check_out_at, r.work_date) : "—"}</td>
                <td className="px-4 py-3">{r.hours_label || "—"}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={r.status} />
                  {r.attendance_text ? <p className="mt-1 text-xs text-muted-foreground">{r.attendance_text}</p> : null}
                  {r.attendance_detail ? <p className="text-xs text-muted-foreground">{r.attendance_detail}</p> : null}
                </td>
              </tr>
            ))}
          </tbody>
      </DataTable>
    </div>
  );
}
