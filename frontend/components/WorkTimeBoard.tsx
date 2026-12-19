"use client";

import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PageHeader } from "@/components/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { ShiftTimeline } from "@/components/ShiftTimeline";
import { api, downloadCsv } from "@/lib/api";
import { formatChartDay, pktDateISO, shiftPktDate } from "@/lib/time";
import { useApiQuery } from "@/lib/useApiQuery";
import { readView, writeView } from "@/lib/viewMemory.mjs";

type Filters = { start: string; end: string; search: string; sort: string; group: string; page: number; team: boolean };

export function WorkTimeBoard({ eyebrow, teamToggle }: { eyebrow: string; teamToggle?: boolean }) {
  const saved = readView("work-time", {
    start: shiftPktDate(pktDateISO(), -6),
    end: pktDateISO(),
    search: "",
    sort: "name",
    group: "employee",
    page: 1,
    team: Boolean(teamToggle),
  });
  const [filters, setFilters] = useState<Filters>(saved as Filters);
  const [openDay, setOpenDay] = useState<any>(null);
  const query = useMemo(() => {
    const params = new URLSearchParams({
      start: filters.start,
      end: filters.end,
      search: filters.search,
      sort: filters.sort,
      group: filters.group,
      page: String(filters.page),
      team: filters.team ? "true" : "false",
    });
    return `/api/time/board?${params.toString()}`;
  }, [filters]);
  const { data, loading, updating, error, retry } = useApiQuery(
    () => api.timeBoard(query),
    () => api.getCached(query),
    [query],
  );

  function update(next: Partial<Filters>) {
    const merged = { ...filters, ...next };
    writeView("work-time", merged);
    setFilters(merged);
  }

  if (!data && loading) return <PageSkeleton />;
  if (!data) {
    return (
      <div className="card space-y-3 p-6" role="alert">
        <p className="text-sm text-red-700">{error || "Work time could not be loaded."}</p>
        <button type="button" className="btn-secondary" onClick={retry}>Retry</button>
      </div>
    );
  }

  const rows = data.page?.items || [];
  return (
    <div className="space-y-8">
      <PageHeader eyebrow={eyebrow} title="Work time" description="Elapsed time split into working, manual break, and idle for each shift." />
      {updating ? <p className="text-xs text-muted-foreground">Updating</p> : null}
      <div className="card grid gap-3 p-4 md:grid-cols-4">
        <input className="input" type="date" value={filters.start} onChange={(event) => update({ start: event.target.value, page: 1 })} aria-label="Start date" />
        <input className="input" type="date" value={filters.end} onChange={(event) => update({ end: event.target.value, page: 1 })} aria-label="End date" />
        <input className="input" placeholder="Search employees" value={filters.search} onChange={(event) => update({ search: event.target.value, page: 1 })} />
        <select className="input" value={filters.sort} onChange={(event) => update({ sort: event.target.value })}>
          <option value="name">Sort by name</option>
          <option value="worked">Sort by worked</option>
          <option value="idle">Sort by idle</option>
          <option value="percent">Sort by working percent</option>
        </select>
        <select className="input" value={filters.group} onChange={(event) => update({ group: event.target.value, page: 1 })}>
          <option value="employee">By employee</option>
          <option value="day">By day</option>
        </select>
        {teamToggle ? (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={filters.team} onChange={(event) => update({ team: event.target.checked, page: 1 })} />
            Direct reports
          </label>
        ) : null}
        <button type="button" className="btn-secondary" onClick={() => downloadCsv(`/api/time/export.csv?start=${filters.start}&end=${filters.end}&team=${filters.team}&search=${encodeURIComponent(filters.search)}`, "work-time.csv")}>Export CSV</button>
      </div>
      <section className="card p-4">
        <h2 className="font-display text-lg">Worked, idle, and break</h2>
        <div className="mt-4 h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.chart || []}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" tickFormatter={formatChartDay} />
              <YAxis />
              <Tooltip />
              <Bar dataKey="worked_minutes" name="Working" fill="#0F7EF5" />
              <Bar dataKey="idle_minutes" name="Idle" fill="#8aa0b5" />
              <Bar dataKey="break_minutes" name="Break" fill="#0F1C2E" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
      <section className="card p-4">
        <h2 className="font-display text-lg">Working percentage</h2>
        <div className="mt-4 h-56">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data.chart || []}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" tickFormatter={formatChartDay} />
              <YAxis domain={[0, 100]} />
              <Tooltip />
              <Line type="monotone" dataKey="working_percent" name="Working %" stroke="#0F7EF5" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="table-head">
            <tr>
              {filters.group === "day" ? <th className="px-4 py-3">Date</th> : null}
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Worked</th>
              <th className="px-4 py-3">Break</th>
              <th className="px-4 py-3">Idle</th>
              <th className="px-4 py-3">Working</th>
              <th className="px-4 py-3">Detail</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row: any) => (
              <tr key={`${row.employee_id}-${row.work_date || "period"}`} className="table-row">
                {filters.group === "day" ? <td className="px-4 py-3">{row.work_date}</td> : null}
                <td className="px-4 py-3">{row.employee_name}</td>
                <td className="px-4 py-3">{row.worked_label}</td>
                <td className="px-4 py-3">{row.break_label}</td>
                <td className="px-4 py-3">{row.idle_label}{row.legacy_label ? ` · ${row.legacy_label}` : ""}</td>
                <td className="px-4 py-3">{(() => {
                  const percent = row.working_percent ?? (row.elapsed_minutes ? Math.round((row.worked_minutes / row.elapsed_minutes) * 1000) / 10 : null);
                  return percent == null ? "—" : `${percent}%`;
                })()}</td>
                <td className="px-4 py-3">
                  {filters.group === "day" ? (
                    <button type="button" className="text-brand" onClick={() => setOpenDay(row)}>Timeline</button>
                  ) : (
                    <span>{row.days} days · idle days {row.idle_days}</span>
                  )}
                  {row.review_label ? <p className="text-xs">{row.review_label}</p> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center gap-3">
        <button type="button" className="btn-secondary" disabled={filters.page <= 1} onClick={() => update({ page: filters.page - 1 })}>Previous</button>
        <p className="text-sm text-muted-foreground">Page {data.page?.page || 1} of {data.page?.pages || 1}</p>
        <button type="button" className="btn-secondary" disabled={(data.page?.page || 1) >= (data.page?.pages || 1)} onClick={() => update({ page: filters.page + 1 })}>Next</button>
      </div>
      {openDay ? (
        <section className="card space-y-3 p-6">
          <h2 className="font-display text-lg">{openDay.employee_name} · {openDay.work_date}</h2>
          <p className="text-sm">{openDay.arithmetic}</p>
          <p className="text-sm text-muted-foreground">Check-in {openDay.check_in_label || "—"} · Check-out {openDay.check_out_label || "—"} · Scheduled {openDay.scheduled_minutes} min · Difference {openDay.difference_minutes} min</p>
          <p className="text-sm">Break allowance used {openDay.break_allowance_used_minutes} of {openDay.break_allowance_minutes} min</p>
          {openDay.review_label ? <p className="text-sm">{openDay.review_label}</p> : null}
          <ShiftTimeline segments={openDay.segments || []} />
        </section>
      ) : null}
    </div>
  );
}
