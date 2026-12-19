"use client";
import { AttendanceCharts } from "@/components/AttendanceChartsLazy";
import { PerformanceBoard } from "@/components/PerformanceBoard";
import { pktDateISO } from "@/lib/time";
import { KpiGrid } from "@/components/KpiGrid";
import { PageHeader } from "@/components/PageHeader";
import { KpiSkeleton } from "@/components/InlineSkeleton";
import { api } from "@/lib/api";
import { useApiQuery } from "@/lib/useApiQuery";

export default function AdminReportsPage() {
  const { data } = useApiQuery(
    () => {
      const end = pktDateISO();
      const start = end.slice(0, 8) + "01";
      return Promise.all([api.hrmReports(), api.attendanceCharts({ start, end })]).then(([reports, charts]) => ({
        reports,
        days: charts.days || [],
      }));
    },
    () => {
      const reports = api.getCached<any>("/api/hrm/reports");
      return reports ? { reports, days: null } : null;
    },
  );
  const reports = data?.reports;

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
          {data?.days ? <AttendanceCharts days={data.days} /> : <div className="card h-64 animate-pulse" />}
        </>
      )}
      <PerformanceBoard />
    </div>
  );
}
