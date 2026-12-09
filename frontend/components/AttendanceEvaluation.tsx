"use client";

import { useEffect, useMemo, useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import { api, downloadCsv } from "@/lib/api";
import { formatPktTime, pktDateISO } from "@/lib/time";

type Bucket = "present" | "late" | "absent" | "incomplete" | "early" | "unscheduled" | "on_leave" | "off_day" | "no_schedule";

const LABELS: Record<string, string> = {
  present: "Present",
  late: "Late",
  absent: "Absent",
  incomplete: "Incomplete",
  early: "Left early",
  unscheduled: "Unscheduled",
  on_leave: "On leave",
  off_day: "Off day",
  no_schedule: "No schedule",
};

const MARKS: Record<string, string> = {
  present: "●",
  late: "▲",
  absent: "■",
  incomplete: "◐",
  early: "▼",
  unscheduled: "◇",
  on_leave: "–",
  off_day: "○",
  no_schedule: "?",
};

function shiftDate(iso: string, days: number) {
  const [year, month, day] = iso.split("-").map(Number);
  const value = new Date(Date.UTC(year, month - 1, day));
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function periodRange(preset: string, customStart: string, customEnd: string) {
  const today = pktDateISO();
  const [year, month, day] = today.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
  if (preset === "this_week") return { start: shiftDate(today, mondayOffset), end: shiftDate(today, mondayOffset + 6) };
  if (preset === "last_week") return { start: shiftDate(today, mondayOffset - 7), end: shiftDate(today, mondayOffset - 1) };
  if (preset === "this_month") return { start: `${today.slice(0, 8)}01`, end: today };
  return { start: customStart || shiftDate(today, -6), end: customEnd || today };
}

function hours(minutes: number) {
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

function StatusLine({ bucket }: { bucket: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span aria-hidden="true">{MARKS[bucket] || "•"}</span>
      <StatusBadge status={LABELS[bucket] || bucket} />
    </span>
  );
}

export function AttendanceEvaluation({ team = false, employees = [] }: { team?: boolean; employees?: { id: number; name: string }[] }) {
  const [preset, setPreset] = useState("this_week");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [view, setView] = useState<"employee" | "day">("employee");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("name");
  const [employeeId, setEmployeeId] = useState("");
  const [teamLeadId, setTeamLeadId] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const range = useMemo(() => periodRange(preset, customStart, customEnd), [preset, customStart, customEnd]);

  async function load(nextPage = page) {
    setError(null);
    setLoading(true);
    try {
      const result = await api.attendanceEvaluation({
        start: range.start,
        end: range.end,
        team: team ? "true" : undefined,
        team_lead_id: teamLeadId || undefined,
        employee_id: employeeId || undefined,
        status,
        search: search.trim() || undefined,
        sort,
        page: String(nextPage),
      });
      setData(result);
      setPage(result[view === "employee" ? "employees" : "days"].page);
    } catch (err: any) {
      setError(err.message || "Could not load attendance");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load(1);
    // The period is applied as soon as it changes. Other filters use Apply.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range.start, range.end, team]);

  const active = data ? (view === "employee" ? data.employees : data.days) : null;

  return (
    <div className="space-y-4">
      <div className="card grid gap-3 p-4 md:grid-cols-4">
        <label className="text-sm">Period
          <select className="input mt-1" value={preset} onChange={(event) => { setPreset(event.target.value); setPage(1); }}>
            <option value="this_week">This week</option>
            <option value="last_week">Last week</option>
            <option value="this_month">This month</option>
            <option value="custom">Custom</option>
          </select>
        </label>
        {preset === "custom" ? (
          <>
            <label className="text-sm">From<input className="input mt-1" type="date" value={customStart} onChange={(event) => setCustomStart(event.target.value)} /></label>
            <label className="text-sm">To<input className="input mt-1" type="date" value={customEnd} onChange={(event) => setCustomEnd(event.target.value)} /></label>
          </>
        ) : null}
        {!team && (data?.options?.teams || []).length ? (
          <label className="text-sm">Team
            <select className="input mt-1" value={teamLeadId} onChange={(event) => setTeamLeadId(event.target.value)}>
              <option value="">All teams</option>
              {data.options.teams.map((lead: { id: number; name: string }) => <option key={lead.id} value={lead.id}>{lead.name}</option>)}
            </select>
          </label>
        ) : null}
        <label className="text-sm">Employee
          <select className="input mt-1" value={employeeId} onChange={(event) => setEmployeeId(event.target.value)}>
            <option value="">{team ? "My team" : "Everyone in scope"}</option>
            {(employees.length ? employees : data?.options?.employees || []).map((person: { id: number; name: string }) => <option key={person.id} value={person.id}>{person.name}</option>)}
          </select>
        </label>
        <label className="text-sm">Status
          <select className="input mt-1" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">All statuses</option>
            {Object.entries(LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="text-sm">Search
          <input className="input mt-1" value={search} placeholder="Employee name" onChange={(event) => setSearch(event.target.value)} />
        </label>
        <label className="text-sm">Sort
          <select className="input mt-1" value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="name">Name</option>
            <option value="punctuality">Punctuality</option>
            <option value="late">Late days</option>
            <option value="hours">Hours worked</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={view === "employee" ? "btn-primary" : "btn-secondary"} onClick={() => setView("employee")}>By employee</button>
        <button type="button" className={view === "day" ? "btn-primary" : "btn-secondary"} onClick={() => setView("day")}>By day</button>
        <button type="button" className="btn-secondary" onClick={() => load(1)}>Apply</button>
        <button type="button" className="btn-secondary" onClick={() => downloadCsv(api.attendanceEvaluationCsv({ start: range.start, end: range.end, team: team ? "true" : undefined, team_lead_id: teamLeadId || undefined, employee_id: employeeId || undefined, status, search: search.trim() || undefined }), "attendance-evaluation.csv")}>Export CSV</button>
      </div>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {loading && !data ? <p className="text-sm text-muted-foreground">Loading attendance…</p> : null}
      {data ? (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
          {(["present", "late", "absent", "incomplete", "early", "unscheduled", "on_leave", "off_day", "no_schedule"] as Bucket[]).map((bucket) => (
            <div key={bucket} className="card p-3">
              <p className="text-xs text-muted-foreground"><span aria-hidden="true">{MARKS[bucket]} </span>{LABELS[bucket]}</p>
              <p className="font-display text-2xl">{data.totals[bucket] || 0}</p>
            </div>
          ))}
        </div>
      ) : null}
      {view === "employee" && data ? data.employees.items.map((person: any) => (
        <article key={person.employee_id} className="card p-4">
          <button type="button" className="flex w-full items-start justify-between gap-3 text-left" onClick={() => setOpenId(openId === person.employee_id ? null : person.employee_id)}>
            <span>
              <span className="block font-medium">{person.employee_name}</span>
              <span className="text-sm text-muted-foreground">{hours(person.worked_minutes)} worked · {hours(person.scheduled_minutes)} scheduled · {person.punctuality == null ? "No punctuality data" : `${person.punctuality}% punctual`}</span>
            </span>
            <span className="text-sm text-brand">{openId === person.employee_id ? "Hide days" : "Show days"}</span>
          </button>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {Object.entries(person.counts).filter(([, count]) => Number(count) > 0).map(([bucket, count]) => (
              <span key={bucket}>{MARKS[bucket]} {LABELS[bucket]} {String(count)}</span>
            ))}
          </div>
          {openId === person.employee_id ? <DayTable rows={person.days} /> : null}
        </article>
      )) : null}
      {view === "day" && data ? data.days.items.map((day: any) => (
        <section key={day.work_date} className="card p-4">
          <h2 className="font-medium">{day.work_date}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{Object.entries(day.counts).filter(([, count]) => Number(count) > 0).map(([bucket, count]) => `${MARKS[bucket]} ${LABELS[bucket]} ${count}`).join(" · ") || "No records"}</p>
          <DayTable rows={day.records} />
        </section>
      )) : null}
      {active && active.pages > 1 ? (
        <div className="flex items-center gap-2">
          <button type="button" className="btn-secondary" disabled={active.page <= 1} onClick={() => load(active.page - 1)}>Previous</button>
          <span className="text-sm">Page {active.page} of {active.pages}</span>
          <button type="button" className="btn-secondary" disabled={active.page >= active.pages} onClick={() => load(active.page + 1)}>Next</button>
        </div>
      ) : null}
    </div>
  );
}

function DayTable({ rows }: { rows: any[] }) {
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <thead className="text-xs text-muted-foreground">
          <tr>
            <th className="py-2">Date</th><th>Shift</th><th>Check-in</th><th>Check-out</th><th>Hours</th><th>Status</th><th>Late / short</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-[#cfdce7]">
              <td className="py-2">{row.work_date}</td>
              <td>{row.shift || "—"}</td>
              <td>{row.check_in_at ? formatPktTime(row.check_in_at) : "—"}</td>
              <td>{row.check_out_at ? formatPktTime(row.check_out_at) : "—"}</td>
              <td>{hours(row.worked_minutes)}</td>
              <td><StatusLine bucket={row.bucket} /></td>
              <td>{row.minutes_late ? `${row.minutes_late}m late` : row.minutes_short ? `${row.minutes_short}m short` : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
