"use client";

import { useEffect, useRef, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { api, downloadCsv } from "@/lib/api";
import { formatChartDay, lastCompletedWeek, pktMonday, shiftPktDate } from "@/lib/time";

function weekChoices() {
  const current = pktMonday();
  return Array.from({ length: 12 }, (_, index) => {
    const start = shiftPktDate(current, -7 * index);
    return { start, end: shiftPktDate(start, 6), current: index === 0 };
  });
}

export default function AdminPerformancePage() {
  const weeks = weekChoices();
  const [week, setWeek] = useState(lastCompletedWeek());
  const [employees, setEmployees] = useState<any[]>([]);
  const [employeeId, setEmployeeId] = useState<number | null>(null);
  const [stats, setStats] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const request = useRef(0);

  useEffect(() => {
    api.adminEmployees().then(setEmployees).catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    if (!employeeId) {
      setStats(null);
      return;
    }
    const token = ++request.current;
    api.weekStats({ week, employee_id: String(employeeId) })
      .then((next) => {
        if (token === request.current) setStats(next);
      })
      .catch((err) => {
        if (token === request.current) setError(err.message);
      });
  }, [employeeId, week]);

  async function downloadOne(id: number, name: string) {
    setBusyId(String(id));
    setError(null);
    setNotice(null);
    try {
      await downloadCsv(api.weeklyReportPath({ employee_id: String(id), week }), `${name}_Week_${week}.pdf`);
      setNotice("Report saved.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not download that report");
    } finally {
      setBusyId(null);
    }
  }

  async function downloadAll() {
    setBusyId("all");
    setError(null);
    setNotice(null);
    try {
      const failures = await downloadCsv(api.weeklyReportZipPath({ week }), `Reports_Week_${week}.zip`);
      setNotice(failures ? `Saved. ${failures} report${failures === 1 ? "" : "s"} could not be included. Open failures.txt in the download.` : "All reports saved.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not download the reports");
    } finally {
      setBusyId(null);
    }
  }

  const summary = stats?.summary;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Admin" title="Employee performance" description="Weekly figures from the same calculations as this page. Download covers the Pakistan Monday to Sunday week." />
      <div className="card flex flex-col gap-3 p-4 md:flex-row md:items-end md:justify-between">
        <label className="text-sm md:w-80">Week
          <select className="input mt-1" value={week} onChange={(event) => setWeek(event.target.value)}>
            {weeks.map((item) => (
              <option key={item.start} value={item.start}>{item.current ? "This week · " : ""}{formatChartDay(item.start)} – {formatChartDay(item.end)}</option>
            ))}
          </select>
        </label>
        <button type="button" className="btn-primary" onClick={downloadAll} disabled={busyId === "all"}>{busyId === "all" ? "Preparing…" : "Download all employees for this week"}</button>
      </div>
      {error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}{" "}
          <button type="button" className="underline" onClick={() => employeeId ? downloadOne(employeeId, stats?.employee_name || "Employee") : downloadAll()}>Retry</button>
        </p>
      ) : null}
      {notice ? <p className="text-sm text-muted-foreground" role="status">{notice}</p> : null}
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {employees.filter((person) => person.status !== "inactive").map((person) => (
              <tr key={person.id} className="border-t border-[#cfdce7]">
                <td className="px-4 py-3">
                  <button type="button" className="text-left text-brand" onClick={() => setEmployeeId(employeeId === person.id ? null : person.id)}>{person.name}</button>
                </td>
                <td className="px-4 py-3">{person.department_name || "—"}</td>
                <td className="px-4 py-3 text-right">
                  <button type="button" className="btn-secondary" onClick={() => downloadOne(person.id, person.name)} disabled={busyId === String(person.id)}>{busyId === String(person.id) ? "Saving…" : "Download"}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {employeeId && summary ? (
        <section className="card space-y-3 p-4 text-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg">{stats.employee_name}</h2>
              <p>{stats.job_title} · {stats.team}</p>
              <p className="text-muted-foreground">{stats.week_start} to {stats.week_end} PKT</p>
            </div>
            <button type="button" className="btn-secondary" onClick={() => downloadOne(employeeId, stats.employee_name)} disabled={busyId === String(employeeId)}>{busyId === String(employeeId) ? "Saving…" : "Download PDF"}</button>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <article className="rounded-xl border border-[#cfdce7] p-3"><p className="text-xs text-muted-foreground">Worked</p><p className="font-display text-2xl">{summary.worked_minutes} min</p></article>
            <article className="rounded-xl border border-[#cfdce7] p-3"><p className="text-xs text-muted-foreground">Idle</p><p className="font-display text-2xl">{summary.idle_minutes} min</p></article>
            <article className="rounded-xl border border-[#cfdce7] p-3"><p className="text-xs text-muted-foreground">Manual break</p><p className="font-display text-2xl">{summary.break_minutes} min</p></article>
          </div>
          <p>Present {summary.present} · Late {summary.late} · Absent {summary.absent} · Leave {summary.on_leave} · Early {summary.early}</p>
          <p>Punctuality {summary.punctuality == null ? "No punctuality data" : `${summary.punctuality}%`}</p>
          <p>Tasks assigned {stats.tasks.assigned}, completed {stats.tasks.completed}, on time {stats.tasks.on_time}, overdue {stats.tasks.overdue}</p>
          <p>Projects {stats.projects.map((project: any) => project.name).join(", ") || "No projects"}</p>
        </section>
      ) : null}
    </div>
  );
}
