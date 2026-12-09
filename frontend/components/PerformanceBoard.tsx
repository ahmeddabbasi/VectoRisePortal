"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import { formatPkt, lastCompletedWeek, pktMonday, shiftPktDate } from "@/lib/time";

type Row = {
  id: number | null;
  employee_id: number;
  employee_name: string;
  department_name: string | null;
  stored: boolean;
  auto_score: number | null;
  deductions: number;
  adjustments: number;
  final_score: number | null;
  attendance_score: number | null;
  task_on_time: number | null;
  trend: number | null;
  calculated_at: string | null;
  components: { key: string; label: string; score: number | null; detail: Record<string, unknown> }[];
  weights?: Record<string, number>;
  period_start: string;
  period_end: string;
};

function periodFor(key: string, customStart: string, customEnd: string) {
  if (key === "this_week") {
    const start = pktMonday();
    return { start, end: shiftPktDate(start, 6) };
  }
  if (key === "last_week") {
    const start = lastCompletedWeek();
    return { start, end: shiftPktDate(start, 6) };
  }
  if (key === "last_month") {
    const today = pktMonday();
    return { start: shiftPktDate(today, -27), end: shiftPktDate(today, 6) };
  }
  return { start: customStart, end: customEnd };
}

function badge(score: number | null) {
  if (score == null) return { mark: "○", text: "Not calculated" };
  if (score >= 80) return { mark: "●", text: "Strong" };
  if (score >= 60) return { mark: "◐", text: "Fair" };
  return { mark: "▲", text: "Needs attention" };
}

function numberText(value: number | null | undefined, suffix = "") {
  return value == null ? "—" : `${value}${suffix}`;
}

export function PerformanceBoard() {
  const [periodKey, setPeriodKey] = useState("last_week");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [team, setTeam] = useState("all");
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [sort, setSort] = useState<{ key: "employee_name" | "final_score"; direction: "asc" | "desc" }>({ key: "employee_name", direction: "asc" });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [calculating, setCalculating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const request = useRef(0);
  const period = periodFor(periodKey, customStart, customEnd);
  const ready = Boolean(period.start && period.end && period.end >= period.start);

  useEffect(() => {
    if (!ready) return;
    const id = ++request.current;
    setLoading(true);
    setError(null);
    api.performanceScores({ period_start: period.start, period_end: period.end })
      .then((next) => {
        if (id !== request.current) return;
        setRows(next);
      })
      .catch((err: Error) => {
        if (id === request.current) setError(err.message);
      })
      .finally(() => {
        if (id === request.current) setLoading(false);
      });
  }, [period.start, period.end, ready]);

  const teams = useMemo(() => Array.from(new Set(rows.map((row) => row.department_name).filter(Boolean))) as string[], [rows]);
  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = rows.filter((row) => (team === "all" || row.department_name === team) && (!query || row.employee_name.toLowerCase().includes(query)));
    return [...filtered].sort((a, b) => {
      const left = sort.key === "employee_name" ? a.employee_name : a.final_score ?? -1;
      const right = sort.key === "employee_name" ? b.employee_name : b.final_score ?? -1;
      if (left < right) return sort.direction === "asc" ? -1 : 1;
      if (left > right) return sort.direction === "asc" ? 1 : -1;
      return a.employee_name.localeCompare(b.employee_name);
    });
  }, [rows, search, team, sort]);
  const stored = visible.filter((row) => row.stored && row.final_score != null);
  const average = stored.length ? Math.round((stored.reduce((sum, row) => sum + (row.final_score || 0), 0) / stored.length) * 10) / 10 : null;
  const top = stored.slice().sort((a, b) => (b.final_score || 0) - (a.final_score || 0))[0];
  const lowest = stored.slice().sort((a, b) => (a.final_score || 0) - (b.final_score || 0))[0];
  const attention = stored.filter((row) => (row.final_score || 0) < 60).length;
  const lastAt = rows.map((row) => row.calculated_at).filter(Boolean).sort().at(-1);
  const selected = rows.find((row) => row.employee_id === selectedId) || null;

  async function calculate() {
    if (!ready || calculating) return;
    const id = ++request.current;
    setCalculating(true);
    setError(null);
    try {
      const result = await api.calculatePerformancePeriod({
        period_start: period.start,
        period_end: period.end,
        employee_ids: visible.map((row) => row.employee_id),
      });
      if (id !== request.current) return;
      setRows(result.scores);
    } catch (err: unknown) {
      if (id === request.current) setError(err instanceof Error ? err.message : "The scores could not be calculated");
    } finally {
      if (id === request.current) setCalculating(false);
    }
  }

  function toggleSort(key: "employee_name" | "final_score") {
    setSort((current) => current.key === key ? { key, direction: current.direction === "asc" ? "desc" : "asc" } : { key, direction: key === "employee_name" ? "asc" : "desc" });
  }

  return (
    <section className="space-y-4">
      <div className="card space-y-3 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid flex-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <label className="text-sm">Period
              <select className="input mt-1" value={periodKey} onChange={(event) => setPeriodKey(event.target.value)}>
                <option value="last_week">Last completed week</option>
                <option value="this_week">This week</option>
                <option value="last_month">Last 4 weeks</option>
                <option value="custom">Custom</option>
              </select>
            </label>
            {periodKey === "custom" ? (
              <>
                <label className="text-sm">From<input className="input mt-1" type="date" value={customStart} onChange={(event) => setCustomStart(event.target.value)} /></label>
                <label className="text-sm">To<input className="input mt-1" type="date" value={customEnd} onChange={(event) => setCustomEnd(event.target.value)} /></label>
              </>
            ) : null}
            <label className="text-sm">Team
              <select className="input mt-1" value={team} onChange={(event) => setTeam(event.target.value)}>
                <option value="all">All teams</option>
                {teams.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </label>
            <label className="text-sm">Search
              <input className="input mt-1" value={search} placeholder="Employee name" onChange={(event) => setSearch(event.target.value)} />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="inline-flex h-11 items-center px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground" onClick={() => setHelp((open) => !open)} aria-expanded={help}>How this score is calculated</button>
            <button type="button" className="btn-primary" onClick={calculate} disabled={!ready || calculating}>{calculating ? "Calculating…" : "Calculate"}</button>
          </div>
        </div>
        {help ? (
          <p className="text-sm text-muted-foreground">
            One stored score is kept for each employee and period. It is a weighted sum of attendance, task completion, deadlines, schedule submission, and evaluation. Schedule submission and evaluation keep their full score when nothing was recorded. Attendance, task completion, and deadlines score 0 when they have no data, and each part keeps its weight. Deductions are the stored penalty. Manual adjustments are not applied. Opening an employee does not calculate again.
          </p>
        ) : null}
        <p className="text-xs text-muted-foreground">Last calculated at {lastAt ? `${formatPkt(lastAt)} PKT` : "not yet"}</p>
      </div>
      {error ? <p className="text-sm text-red-700" role="alert">{error}</p> : null}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <article className="card p-4"><p className="text-xs text-muted-foreground">Average score</p><p className="font-display text-2xl">{numberText(average)}</p></article>
        <article className="card p-4"><p className="text-xs text-muted-foreground">Top performer</p><p className="font-display text-lg">{top ? `${top.employee_name} · ${top.final_score}` : "—"}</p></article>
        <article className="card p-4"><p className="text-xs text-muted-foreground">Lowest</p><p className="font-display text-lg">{lowest ? `${lowest.employee_name} · ${lowest.final_score}` : "—"}</p></article>
        <article className="card p-4"><p className="text-xs text-muted-foreground">Needs attention</p><p className="font-display text-2xl">{attention}</p></article>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[52rem] text-left text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-3"><button type="button" onClick={() => toggleSort("employee_name")}>Employee</button></th>
              <th className="px-4 py-3"><button type="button" onClick={() => toggleSort("final_score")}>Final score</button></th>
              <th className="px-4 py-3">Auto score</th>
              <th className="px-4 py-3">Deductions</th>
              <th className="px-4 py-3">Adjustments</th>
              <th className="px-4 py-3">Attendance</th>
              <th className="px-4 py-3">Tasks on time</th>
              <th className="px-4 py-3">Trend</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => {
              const mark = badge(row.final_score);
              return (
                <tr key={row.employee_id} className="border-t border-[#cfdce7]">
                  <td className="px-4 py-3">
                    <button type="button" className="text-left text-brand" onClick={() => setSelectedId(selectedId === row.employee_id ? null : row.employee_id)}>{row.employee_name}</button>
                  </td>
                  <td className="px-4 py-3"><span>{mark.mark} {mark.text}{row.final_score == null ? "" : ` ${row.final_score}`}</span></td>
                  <td className="px-4 py-3">{numberText(row.auto_score)}</td>
                  <td className="px-4 py-3">{row.stored ? row.deductions : "—"}</td>
                  <td className="px-4 py-3">{row.stored ? row.adjustments : "—"}</td>
                  <td className="px-4 py-3">{numberText(row.attendance_score, "%")}</td>
                  <td className="px-4 py-3">{numberText(row.task_on_time, "%")}</td>
                  <td className="px-4 py-3">{row.trend == null ? "—" : `${row.trend > 0 ? "↑" : row.trend < 0 ? "↓" : "→"} ${row.trend}`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {loading && !rows.length ? <p className="p-4 text-sm text-muted-foreground">Loading stored scores…</p> : null}
        {!loading && !visible.length ? <p className="p-4 text-sm text-muted-foreground">No employees match these filters.</p> : null}
      </div>
      {selected ? (
        <aside className="card space-y-4 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg">{selected.employee_name}</h2>
              <p className="text-sm text-muted-foreground">{selected.period_start} to {selected.period_end} PKT</p>
            </div>
            <button type="button" className="text-sm text-brand" onClick={() => setSelectedId(null)}>Close</button>
          </div>
          {!selected.stored ? <p className="text-sm">No stored score for this period. Calculate keeps this list in the same order.</p> : (
            <>
              <ul className="space-y-2 text-sm">
                {selected.components.map((item) => (
                  <li key={item.key} className="flex items-center justify-between gap-3 border-t border-[#cfdce7] py-2">
                    <span>{item.label}{item.detail?.unrecorded ? <span className="text-muted-foreground"> · full score, nothing recorded</span> : null}</span>
                    <span>{item.score == null ? "—" : item.score}</span>
                  </li>
                ))}
              </ul>
              <p className="text-sm">Deductions {selected.deductions}. No deduction reasons are stored.</p>
              <p className="text-sm">Manual adjustments {selected.adjustments}. No manual adjustments are recorded.</p>
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">Trend against the previous stored period</p>
                {selected.trend == null ? <p className="text-sm">No earlier score</p> : (
                  <div className="flex items-end gap-4" aria-label="Score trend">
                    <div className="flex flex-col items-center">
                      <div className="w-8 rounded-sm bg-[#0f1c2e]" style={{ height: `${8 + Math.max(0, (selected.final_score || 0) - selected.trend)}px` }} />
                      <span className="text-[10px]">Previous {(selected.final_score || 0) - selected.trend}</span>
                    </div>
                    <div className="flex flex-col items-center">
                      <div className="w-8 rounded-sm bg-[#0f7ef5]" style={{ height: `${8 + (selected.final_score || 0)}px` }} />
                      <span className="text-[10px]">This period {selected.final_score}</span>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </aside>
      ) : null}
    </section>
  );
}
