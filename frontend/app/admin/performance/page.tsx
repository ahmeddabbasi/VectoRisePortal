"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { api, downloadCsv } from "@/lib/api";
import { pktDateISO } from "@/lib/time";

export default function AdminPerformancePage() {
  const [employees, setEmployees] = useState<any[]>([]);
  const [employeeId, setEmployeeId] = useState<number | null>(null);
  const [week, setWeek] = useState(pktDateISO());
  const [stats, setStats] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.adminEmployees().then((rows) => {
      setEmployees(rows);
      if (rows[0]) setEmployeeId(rows[0].id);
    }).catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    if (!employeeId) return;
    api.weekStats({ week, employee_id: String(employeeId) }).then(setStats).catch((err) => setError(err.message));
  }, [employeeId, week]);

  const summary = stats?.summary;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Admin" title="Employee performance" description="The same week figures used on the weekly report. The new score formula is not applied until it is approved." />
      <div className="card grid gap-3 p-4 md:grid-cols-2">
        <label className="text-sm">Employee
          <select className="input mt-1" value={employeeId || ""} onChange={(event) => setEmployeeId(Number(event.target.value))}>
            {employees.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
          </select>
        </label>
        <label className="text-sm">Week
          <input className="input mt-1" type="date" value={week} onChange={(event) => setWeek(event.target.value)} />
        </label>
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {summary ? (
        <div className="grid gap-3 md:grid-cols-3">
          <article className="card p-4"><p className="text-xs text-muted-foreground">Worked</p><p className="font-display text-2xl">{summary.worked_minutes} min</p></article>
          <article className="card p-4"><p className="text-xs text-muted-foreground">Idle</p><p className="font-display text-2xl">{summary.idle_minutes} min</p></article>
          <article className="card p-4"><p className="text-xs text-muted-foreground">Manual break</p><p className="font-display text-2xl">{summary.break_minutes} min</p></article>
        </div>
      ) : null}
      {stats ? (
        <section className="card space-y-2 p-4 text-sm">
          <h2 className="font-display text-lg">{stats.employee_name}</h2>
          <p>{stats.job_title} · {stats.team}</p>
          <p>Present {summary.present} · Late {summary.late} · Absent {summary.absent} · Leave {summary.on_leave} · Early {summary.early}</p>
          <p>Punctuality {summary.punctuality == null ? "no data" : `${summary.punctuality}%`}</p>
          <p>Tasks assigned {stats.tasks.assigned}, completed {stats.tasks.completed}, on time {stats.tasks.on_time}, overdue {stats.tasks.overdue}</p>
          <p>Projects {stats.projects.map((project: any) => project.name).join(", ") || "None"}</p>
          <button type="button" className="btn-secondary" onClick={() => downloadCsv(api.weeklyReportPath({ employee_id: String(employeeId), week }), `${stats.employee_name}_Week_${stats.week_start}.pdf`)}>Download PDF</button>
        </section>
      ) : null}
    </div>
  );
}
