"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { RecordCheckout, type CorrectionRecord } from "@/components/RecordCheckout";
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

type AttendanceFilters = {
  preset: string;
  customStart: string;
  customEnd: string;
  search: string;
  status: string;
  sort: string;
  employeeId: string;
  teamLeadId: string;
};

const STARTING_FILTERS: AttendanceFilters = {
  preset: "this_week",
  customStart: "",
  customEnd: "",
  search: "",
  status: "all",
  sort: "name",
  employeeId: "",
  teamLeadId: "",
};

export function AttendanceEvaluation({ team = false, employees = [], canCorrect = false }: { team?: boolean; employees?: { id: number; name: string }[]; canCorrect?: boolean }) {
  const [draft, setDraft] = useState<AttendanceFilters>(STARTING_FILTERS);
  const [applied, setApplied] = useState<AttendanceFilters>(STARTING_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [view, setView] = useState<"employee" | "day">("employee");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [correcting, setCorrecting] = useState<CorrectionRecord | null>(null);
  const range = useMemo(() => periodRange(applied.preset, applied.customStart, applied.customEnd), [applied]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(applied);

  async function load(nextPage = page) {
    setError(null);
    setLoading(true);
    try {
      const result = await api.attendanceEvaluation({
        start: range.start,
        end: range.end,
        team: team ? "true" : undefined,
        team_lead_id: applied.teamLeadId || undefined,
        employee_id: applied.employeeId || undefined,
        status: applied.status,
        search: applied.search.trim() || undefined,
        sort: applied.sort,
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
    // Apply is the only control that changes the applied filters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applied, team]);

  useEffect(() => {
    if (!canCorrect) return;
    const refresh = () => { load(page); };
    window.addEventListener("attendance-corrected", refresh);
    return () => window.removeEventListener("attendance-corrected", refresh);
    // Reload the open employee after a checkout is recorded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canCorrect, applied, team, page]);

  async function exportCsv() {
    setExporting(true);
    setError(null);
    try {
      await downloadCsv(api.attendanceEvaluationCsv({
        start: range.start,
        end: range.end,
        team: team ? "true" : undefined,
        team_lead_id: applied.teamLeadId || undefined,
        employee_id: applied.employeeId || undefined,
        status: applied.status,
        search: applied.search.trim() || undefined,
      }), "attendance-evaluation.csv");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not download that export");
    } finally {
      setExporting(false);
    }
  }

  const active = data ? (view === "employee" ? data.employees : data.days) : null;

  return (
    <div className="space-y-4 pb-24 md:pb-0">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Attendance view">
        <button type="button" className={view === "employee" ? "btn-secondary border-[#0f1c2e] text-[#0f1c2e]" : "btn-secondary"} aria-pressed={view === "employee"} onClick={() => setView("employee")}>By employee</button>
        <button type="button" className={view === "day" ? "btn-secondary border-[#0f1c2e] text-[#0f1c2e]" : "btn-secondary"} aria-pressed={view === "day"} onClick={() => setView("day")}>By day</button>
      </div>
      <div className="card p-4 pb-24 md:pb-4">
        <button type="button" className="btn-secondary mb-3 md:hidden" onClick={() => setFiltersOpen((open) => !open)} aria-expanded={filtersOpen}>{filtersOpen ? "Hide filters" : "Show filters"}</button>
        <div className={`${filtersOpen ? "grid" : "hidden"} gap-3 md:grid md:grid-cols-4`}>
          <label className="text-sm">Date range
            <select className="input mt-1" value={draft.preset} onChange={(event) => setDraft({ ...draft, preset: event.target.value })}>
              <option value="this_week">This week</option>
              <option value="last_week">Last week</option>
              <option value="this_month">This month</option>
              <option value="custom">Custom</option>
            </select>
          </label>
          {draft.preset === "custom" ? (
            <>
              <label className="text-sm">From<input className="input mt-1" type="date" value={draft.customStart} onChange={(event) => setDraft({ ...draft, customStart: event.target.value })} /></label>
              <label className="text-sm">To<input className="input mt-1" type="date" value={draft.customEnd} onChange={(event) => setDraft({ ...draft, customEnd: event.target.value })} /></label>
            </>
          ) : null}
          {!team && (data?.options?.teams || []).length ? (
            <label className="text-sm">Team
              <select className="input mt-1" value={draft.teamLeadId} onChange={(event) => setDraft({ ...draft, teamLeadId: event.target.value })}>
                <option value="">All teams</option>
                {data.options.teams.map((lead: { id: number; name: string }) => <option key={lead.id} value={lead.id}>{lead.name}</option>)}
              </select>
            </label>
          ) : null}
          <label className="text-sm">Employee
            <select className="input mt-1" value={draft.employeeId} onChange={(event) => setDraft({ ...draft, employeeId: event.target.value })}>
              <option value="">{team ? "My team" : "Everyone in scope"}</option>
              {(employees.length ? employees : data?.options?.employees || []).map((person: { id: number; name: string }) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>
          <label className="text-sm">Status
            <select className="input mt-1" value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value })}>
              <option value="all">All statuses</option>
              {Object.entries(LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <label className="text-sm">Search
            <input className="input mt-1" value={draft.search} placeholder="Employee name" onChange={(event) => setDraft({ ...draft, search: event.target.value })} />
          </label>
        </div>
        <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-2 border-t border-[#cfdce7] bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:static md:z-auto md:mt-4 md:border-0 md:bg-transparent md:p-0">
          <button type="button" className="btn-primary" onClick={() => setApplied(draft)} disabled={!dirty || loading}>Apply</button>
          <button type="button" className="inline-flex h-11 items-center px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground" onClick={() => { setDraft(STARTING_FILTERS); setApplied(STARTING_FILTERS); }}>Reset</button>
          <button type="button" className="btn-secondary ml-auto" onClick={exportCsv} disabled={exporting}>{exporting ? "Exporting…" : "↓ Export CSV"}</button>
        </div>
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
          {openId === person.employee_id ? (
            <DayTable
              rows={person.days}
              canCorrect={canCorrect}
              correctingId={correcting?.id ?? null}
              onCorrect={setCorrecting}
              onSaved={() => setCorrecting(null)}
              onCancel={() => setCorrecting(null)}
            />
          ) : null}
        </article>
      )) : null}
      {view === "day" && data ? data.days.items.map((day: any) => (
        <section key={day.work_date} className="card p-4">
          <h2 className="font-medium">{day.work_date}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{Object.entries(day.counts).filter(([, count]) => Number(count) > 0).map(([bucket, count]) => `${MARKS[bucket]} ${LABELS[bucket]} ${count}`).join(" · ") || "No records"}</p>
          <DayTable
            rows={day.records}
            canCorrect={canCorrect}
            correctingId={correcting?.id ?? null}
            onCorrect={setCorrecting}
            onSaved={() => setCorrecting(null)}
            onCancel={() => setCorrecting(null)}
          />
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

function DayTable({
  rows,
  canCorrect = false,
  correctingId = null,
  onCorrect,
  onSaved,
  onCancel,
}: {
  rows: any[];
  canCorrect?: boolean;
  correctingId?: number | null;
  onCorrect?: (row: CorrectionRecord) => void;
  onSaved?: () => void;
  onCancel?: () => void;
}) {
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <thead className="text-xs text-muted-foreground">
          <tr>
            <th className="py-2">Date</th><th>Shift</th><th>Check-in</th><th>Check-out</th><th>Hours</th><th>Status</th><th>Late / short</th>
            {canCorrect ? <th /> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <Fragment key={row.id}>
              <tr className="border-t border-[#cfdce7]">
                <td className="py-2">{row.work_date}</td>
                <td>{row.shift || "—"}</td>
                <td>{row.check_in_at ? formatPktTime(row.check_in_at) : "—"}</td>
                <td>{row.check_out_at ? formatPktTime(row.check_out_at) : "—"}</td>
                <td>{hours(row.worked_minutes)}</td>
                <td><StatusLine bucket={row.bucket} /></td>
                <td>{row.minutes_late ? `${row.minutes_late}m late` : row.minutes_short ? `${row.minutes_short}m short` : "—"}</td>
                {canCorrect ? (
                  <td>
                    <button
                      type="button"
                      className="text-xs font-semibold text-brand"
                      aria-pressed={correctingId === row.id}
                      onClick={() => (correctingId === row.id ? onCancel?.() : onCorrect?.(row))}
                    >
                      Correct
                    </button>
                  </td>
                ) : null}
              </tr>
              {canCorrect && correctingId === row.id ? (
                <tr>
                  <td colSpan={8} className="bg-[#f4f8fb] py-3">
                    <RecordCheckout key={row.id} record={row} onSaved={() => onSaved?.()} onCancel={() => onCancel?.()} />
                  </td>
                </tr>
              ) : null}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
