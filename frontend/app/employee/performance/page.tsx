"use client";

import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { KpiGrid } from "@/components/KpiGrid";
import { PageHeader } from "@/components/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { api, downloadCsv } from "@/lib/api";
import { formatChartDay, lastCompletedWeek, pktMonday, shiftPktDate } from "@/lib/time";
import { useCachedQuery } from "@/lib/useApiQuery";

export default function EmployeePerformancePage() {
  const { user } = useAuth();
  const { data, loading } = useCachedQuery("/api/employee/performance", () => api.employeePerformance());
  const [week, setWeek] = useState(lastCompletedWeek());
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  if (!data && loading) return <PageSkeleton />;
  if (!data) return null;

  const latestScore = data.score_history?.[0];
  const weeks = Array.from({ length: 12 }, (_, index) => {
    const start = shiftPktDate(pktMonday(), -7 * index);
    return { start, end: shiftPktDate(start, 6), current: index === 0 };
  });

  async function downloadReport() {
    if (!user?.employee_id || busy) return;
    setBusy(true);
    setDownloadError(null);
    setNotice(null);
    try {
      await downloadCsv(api.weeklyReportPath({ employee_id: String(user.employee_id), week }), "weekly-report.pdf");
      setNotice("Report saved.");
    } catch (err: unknown) {
      setDownloadError(err instanceof Error ? err.message : "Could not download that report");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Employee" title="Performance Analytics" description="Objective metrics based on attendance, tasks, and schedule compliance." />
      {user?.employee_id ? (
        <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
          <label className="text-sm sm:w-80">Week
            <select className="input mt-1" value={week} onChange={(event) => setWeek(event.target.value)}>
              {weeks.map((item) => <option key={item.start} value={item.start}>{item.current ? "This week · " : ""}{formatChartDay(item.start)} – {formatChartDay(item.end)}</option>)}
            </select>
          </label>
          <button type="button" className="btn-secondary" onClick={downloadReport} disabled={busy}>{busy ? "Saving…" : "Download PDF"}</button>
        </div>
      ) : null}
      {downloadError ? <p className="text-sm text-red-700">{downloadError} <button type="button" className="underline" onClick={downloadReport}>Retry</button></p> : null}
      {notice ? <p className="text-sm text-muted-foreground" role="status">{notice}</p> : null}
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
      unrecorded: Boolean(scores[key]?.detail?.unrecorded),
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
            <span className="text-right text-muted-foreground">{row.score}% · weight {row.weight}%{row.unrecorded ? " · full score, nothing recorded" : ""}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
