"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { WorkTimeSummary } from "@/components/WorkTimeSummary";
import { readView, writeView } from "@/lib/viewMemory.mjs";
import { PageHeader } from "@/components/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { api } from "@/lib/api";
import { useApiQuery } from "@/lib/useApiQuery";

const PAGE_SIZE = 12;

function trendLabel(trend: string) {
  if (trend === "up") return "Up ▲";
  if (trend === "down") return "Down ▼";
  if (trend === "flat") return "Flat →";
  return "No trend";
}

export default function AdminEvaluationsPage() {
  const { data, loading, error, retry, setData } = useApiQuery(
    () => Promise.all([api.evaluationSummary(), api.adminEmployees()]).then(([rows, employees]) => ({ rows, employees })),
    () => {
      const rows = api.getCached<any[]>("/api/admin/evaluations/summary");
      const employees = api.getCached<any[]>("/api/admin/employees");
      return rows && employees ? { rows, employees } : null;
    },
  );
  const saved = readView("evaluations", { search: "", team: "all", sort: "name", page: 0 });
  const [search, setSearch] = useState<string>(saved.search);
  const [team, setTeam] = useState<string>(saved.team);
  const [sort, setSort] = useState<string>(saved.sort);
  const [page, setPage] = useState<number>(saved.page);
  const [workTime, setWorkTime] = useState<any>(null);
  const [form, setForm] = useState({ employee_id: 0, period_start: "", period_end: "", score: 80, comments: "", strengths: "", improvements: "", goals: "", private_notes: "" });
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    writeView("evaluations", { search, team, sort, page });
  }, [search, team, sort, page]);
  useEffect(() => {
    if (!form.employee_id || !form.period_start || !form.period_end) {
      setWorkTime(null);
      return;
    }
    api.timeSummary(form.employee_id, form.period_start, form.period_end).then(setWorkTime).catch(() => setWorkTime(null));
  }, [form.employee_id, form.period_start, form.period_end]);
  const teams = useMemo(() => Array.from(new Set((data?.rows || []).map((row: any) => row.team).filter(Boolean))), [data]);
  const filtered = useMemo(() => {
    const rows = [...(data?.rows || [])].filter((row: any) => {
      const matchesSearch = row.name.toLowerCase().includes(search.trim().toLowerCase());
      const matchesTeam = team === "all" || row.team === team;
      return matchesSearch && matchesTeam;
    });
    rows.sort((a: any, b: any) => {
      if (sort === "score") return (b.latest_score ?? -1) - (a.latest_score ?? -1);
      if (sort === "count") return b.count - a.count;
      return a.name.localeCompare(b.name);
    });
    return rows;
  }, [data, search, team, sort]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const shown = filtered.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    try {
      await api.createEvaluation(form);
      const [rows, employees] = await Promise.all([api.evaluationSummary(), api.adminEmployees()]);
      setData({ rows, employees });
      setMessage("Evaluation saved.");
    } catch (err: any) {
      setMessage(err.message);
    }
  }

  if (!data && loading) return <PageSkeleton />;
  if (!data) {
    return (
      <div className="card space-y-3 p-6" role="alert">
        <p className="text-sm text-red-700">{error || "Evaluations could not be loaded."}</p>
        <button type="button" className="btn-secondary" onClick={retry}>Retry</button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Admin" title="HR Evaluations" description="Each employee, their latest score, and whether they have opened it." />
      {message ? <p className="text-sm text-brand">{message}</p> : null}
      <form onSubmit={submit} className="card grid gap-4 p-6 md:grid-cols-2">
        <select className="input" value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: Number(e.target.value) })} required>
          <option value={0}>Choose an employee</option>
          {(data.employees || []).map((employee: any) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
        </select>
        <input className="input" type="number" min={0} max={100} value={form.score} onChange={(e) => setForm({ ...form, score: Number(e.target.value) })} required />
        <input className="input" type="date" value={form.period_start} onChange={(e) => setForm({ ...form, period_start: e.target.value })} required />
        <input className="input" type="date" value={form.period_end} onChange={(e) => setForm({ ...form, period_end: e.target.value })} required />
        <textarea className="input md:col-span-2 min-h-16" placeholder="Strengths" value={form.strengths} onChange={(e) => setForm({ ...form, strengths: e.target.value })} />
        <textarea className="input md:col-span-2 min-h-16" placeholder="Areas to improve" value={form.improvements} onChange={(e) => setForm({ ...form, improvements: e.target.value })} />
        <textarea className="input md:col-span-2 min-h-16" placeholder="Goals" value={form.goals} onChange={(e) => setForm({ ...form, goals: e.target.value })} />
        <textarea className="input md:col-span-2 min-h-16" placeholder="Comments shared with the employee" value={form.comments} onChange={(e) => setForm({ ...form, comments: e.target.value })} />
        <textarea className="input md:col-span-2 min-h-16" placeholder="Private notes, hidden from the employee" value={form.private_notes} onChange={(e) => setForm({ ...form, private_notes: e.target.value })} />
        <div className="md:col-span-2 rounded-xl border border-ink/10 p-4">
          <WorkTimeSummary summary={workTime} />
        </div>
        <button type="submit" className="btn-primary md:col-span-2">Save evaluation</button>
      </form>
      <div className="card grid gap-3 p-4 md:grid-cols-3">
        <input className="input" placeholder="Search employees" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} />
        <select className="input" value={team} onChange={(e) => { setTeam(e.target.value); setPage(0); }}>
          <option value="all">All teams</option>
          {teams.map((name) => <option key={String(name)} value={String(name)}>{String(name)}</option>)}
        </select>
        <select className="input" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="name">Sort by name</option>
          <option value="score">Sort by latest score</option>
          <option value="count">Sort by evaluation count</option>
        </select>
      </div>
      {shown.length === 0 ? <p className="text-sm text-muted-foreground">No employees match that search.</p> : null}
      <div className="grid gap-3 md:hidden">
        {shown.map((row: any) => (
          <Link key={row.employee_id} href={`/admin/evaluations/${row.employee_id}`} className="card block p-4">
            <p className="font-medium">{row.name}</p>
            <p className="text-sm text-muted-foreground">{row.team || "No team"} · {row.status}</p>
            <p className="mt-2 text-sm">{row.latest_score == null ? "No score" : `${row.latest_score}%`} · {trendLabel(row.trend)} · {row.count} evaluations</p>
          </Link>
        ))}
      </div>
      <div className="card hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead className="table-head">
            <tr>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Team</th>
              <th className="px-4 py-3">Latest score</th>
              <th className="px-4 py-3">Latest date</th>
              <th className="px-4 py-3">Count</th>
              <th className="px-4 py-3">Trend</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((row: any) => (
              <tr key={row.employee_id} className="table-row">
                <td className="px-4 py-3"><Link href={`/admin/evaluations/${row.employee_id}`} className="text-brand hover:underline">{row.name}</Link></td>
                <td className="px-4 py-3">{row.team || "—"}</td>
                <td className="px-4 py-3">{row.latest_score == null ? "—" : `${row.latest_score}%`}</td>
                <td className="px-4 py-3">{row.latest_date || "—"}</td>
                <td className="px-4 py-3">{row.count}</td>
                <td className="px-4 py-3">{trendLabel(row.trend)}</td>
                <td className="px-4 py-3">{row.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center gap-3">
        <button type="button" className="btn-secondary" disabled={page === 0} onClick={() => setPage((value) => value - 1)}>Previous</button>
        <p className="text-sm text-muted-foreground">Page {page + 1} of {pages}</p>
        <button type="button" className="btn-secondary" disabled={page + 1 >= pages} onClick={() => setPage((value) => value + 1)}>Next</button>
      </div>
    </div>
  );
}
