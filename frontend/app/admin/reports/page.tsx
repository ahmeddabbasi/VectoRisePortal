"use client";
import { useEffect, useState } from "react";
import { AttendanceCharts } from "@/components/AttendanceCharts";
import { PerformanceBoard } from "@/components/PerformanceBoard";
import { pktDateISO } from "@/lib/time";
import { KpiGrid } from "@/components/KpiGrid";
import { PageHeader } from "@/components/PageHeader";
import { KpiSkeleton } from "@/components/InlineSkeleton";
import { api } from "@/lib/api";
import { useApiQuery } from "@/lib/useApiQuery";

export default function AdminReportsPage() {
  const { data } = useApiQuery(
    () => api.hrmReports(),
    () => api.getCached<any>("/api/hrm/reports"),
  );
  const reports = data;

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Admin" title="HRM Reports" description="Attendance trends, task completion, and performance analytics." />
      {!reports ? (
        <KpiSkeleton count={4} />
      ) : (
        <>
          <KpiGrid items={[
            { label: "Active Employees", value: reports.employee_count },
            { label: "Total Tasks", value: reports.task_stats?.total ?? 0 },
            { label: "Completed", value: reports.task_stats?.completed ?? 0 },
            { label: "Overdue", value: reports.task_stats?.overdue ?? 0 },
          ]} />
          <ReportCharts />
        </>
      )}
      <PerformanceBoard />
    </div>
  );
}

function ReportCharts() {
  const [days, setDays] = useState<any[] | null>(null);
  useEffect(() => {
    const end = pktDateISO();
    const start = end.slice(0, 8) + "01";
    api.attendanceCharts({ start, end }).then((result) => setDays(result.days || [])).catch(() => setDays([]));
  }, []);
  if (!days) return <div className="card h-64 animate-pulse" />;
  return <AttendanceCharts days={days} />;
}
