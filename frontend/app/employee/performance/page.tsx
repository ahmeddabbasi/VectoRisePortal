"use client";

import { useAuth } from "@/contexts/AuthContext";
import { KpiGrid } from "@/components/KpiGrid";
import { PageHeader } from "@/components/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { api, downloadCsv } from "@/lib/api";
import { pktDateISO } from "@/lib/time";
import { useCachedQuery } from "@/lib/useApiQuery";

export default function EmployeePerformancePage() {
  const { user } = useAuth();
  const { data, loading } = useCachedQuery("/api/employee/performance", () => api.employeePerformance());

  if (!data && loading) return <PageSkeleton />;
  if (!data) return null;

  const latestScore = data.score_history?.[0];

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Employee" title="Performance Analytics" description="Objective metrics based on attendance, tasks, and schedule compliance." />
      {user?.employee_id ? (
        <button type="button" className="btn-secondary" onClick={() => downloadCsv(api.weeklyReportPath({ employee_id: String(user.employee_id), week: pktDateISO() }), "weekly-report.pdf")}>
          Download this week's PDF
        </button>
      ) : null}
      <KpiGrid items={[
        { label: "Attendance Score", value: `${data.attendance_score ?? 0}%` },
        { label: "Task Score", value: `${data.task_score ?? 0}%` },
        { label: "Schedule Score", value: `${data.schedule_score ?? 0}%` },
        { label: "Latest Total Score", value: latestScore ? `${latestScore.total_score}%` : "—" },
      ]} />
      <div className="grid gap-6 md:grid-cols-2">
        <div className="card p-6">
          <h2 className="font-display text-lg">Task Metrics</h2>
          <ul className="mt-4 space-y-2 text-sm">
            <li>Assigned: {data.tasks?.assigned ?? 0}</li>
            <li>Completed: {data.tasks?.completed ?? 0}</li>
            <li>Overdue: {data.tasks?.overdue ?? 0}</li>
          </ul>
        </div>
        <div className="card p-6">
          <h2 className="font-display text-lg">Attendance Metrics</h2>
          <ul className="mt-4 space-y-2 text-sm">
            <li>On-time days: {data.attendance?.on_time ?? 0}</li>
            <li>Late days: {data.attendance?.late ?? 0}</li>
            <li>Incomplete: {data.attendance?.incomplete ?? 0}</li>
          </ul>
        </div>
      </div>
      {data.evaluations?.length ? (
        <div className="card p-6">
          <h2 className="font-display text-lg">HR Evaluations</h2>
          {data.evaluations.map((e: any, i: number) => (
            <div key={i} className="mt-4 border-t border-ink/10 pt-4">
              <p className="font-medium">Score: {e.score}%</p>
              <p className="text-sm text-muted-foreground">{e.comments}</p>
            </div>
          ))}
        </div>
      ) : null}
      {latestScore?.breakdown ? <ScoreBreakdown raw={latestScore.breakdown} /> : null}
    </div>
  );
}

const SCORE_LABELS: Record<string, string> = {
  attendance: "Attendance",
  task_completion: "Task completion",
  deadline: "Deadlines",
  schedule: "Schedule",
  evaluation: "Evaluations",
};

function ScoreBreakdown({ raw }: { raw: unknown }) {
  let parsed: any = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  const weights = parsed?.weights && typeof parsed.weights === "object" ? parsed.weights : {};
  const scores = parsed?.scores && typeof parsed.scores === "object" ? parsed.scores : {};
  const rows = Object.keys(SCORE_LABELS)
    .filter((key) => scores[key] || weights[key] != null)
    .map((key) => ({
      label: SCORE_LABELS[key],
      score: Number(scores[key]?.score ?? 0),
      weight: Number(weights[key] ?? 0),
    }));
  if (!rows.length) return null;
  return (
    <div className="card p-6">
      <h2 className="font-display text-lg">Score breakdown</h2>
      <p className="mt-2 text-sm text-muted-foreground">The total is the weighted combination of these scores.</p>
      <ul className="mt-4 divide-y divide-[#0f1c2e]/10">
        {rows.map((row) => (
          <li key={row.label} className="flex items-center justify-between gap-4 py-3 text-sm">
            <span>{row.label}</span>
            <span className="text-right text-muted-foreground">{row.score}% · weight {row.weight}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
