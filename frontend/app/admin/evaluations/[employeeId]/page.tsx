"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { WorkTimeSummary } from "@/components/WorkTimeSummary";
import { PageSkeleton } from "@/components/PageSkeleton";
import { api, downloadCsv } from "@/lib/api";
import { useApiQuery } from "@/lib/useApiQuery";

function band(score: number) {
  if (score >= 85) return "Strong";
  if (score >= 70) return "Steady";
  return "Needs attention";
}

function changeLabel(change: number | null) {
  if (change == null) return "First evaluation";
  if (change > 0) return `Up ▲ ${change}`;
  if (change < 0) return `Down ▼ ${Math.abs(change)}`;
  return "Flat → 0";
}

export default function AdminEmployeeEvaluationsPage() {
  const params = useParams<{ employeeId: string }>();
  const employeeId = Number(params.employeeId);
  const { data, loading, error, retry } = useApiQuery(
    () => api.employeeEvaluations(employeeId),
    () => api.getCached(`/api/admin/evaluations/employee/${employeeId}`),
    [employeeId],
  );
  const [openId, setOpenId] = useState<number | null>(null);
  const [left, setLeft] = useState<number | "">("");
  const [right, setRight] = useState<number | "">("");
  const [compare, setCompare] = useState<any>(null);
  const [period, setPeriod] = useState("");
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [score, setScore] = useState("");
  const [comments, setComments] = useState("");
  const [editError, setEditError] = useState<string | null>(null);

  if (!data && loading) return <PageSkeleton />;
  if (!data) {
    return (
      <div className="card space-y-3 p-6" role="alert">
        <p className="text-sm text-red-700">{error || "That evaluation page could not be loaded."}</p>
        <button type="button" className="btn-secondary" onClick={retry}>Retry</button>
      </div>
    );
  }

  const history = (data.history || []).filter((row: any) => !period || row.period_end >= period);
  const all = [data.latest, ...(data.history || [])].filter(Boolean);

  async function runCompare() {
    if (!left || !right) return;
    setCompare(await api.compareEvaluations(Number(left), Number(right)));
  }

  async function exportCsv() {
    setDownloadError(null);
    try {
      await downloadCsv(`/api/admin/evaluations/employee/${employeeId}/history.csv`, "evaluations.csv");
    } catch (err: any) {
      setDownloadError(err.message || "Could not download that export");
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Admin" title={data.employee.name} description={`${data.employee.team || "No team"} · ${data.latest ? `${data.latest.score}% latest` : "No evaluation yet"}`} />
      <p className="text-sm"><Link href="/admin/evaluations" className="text-brand hover:underline">Back to employees</Link></p>
      <section className="card grid gap-4 p-6 md:grid-cols-3">
        <div>
          <p className="kpi-label">Current score</p>
          <p className="mt-2 font-display text-2xl">{data.latest ? `${data.latest.score}%` : "—"}</p>
          <p className="text-sm text-muted-foreground">{data.latest ? band(data.latest.score) : "No evaluation"}</p>
        </div>
        <div>
          <p className="kpi-label">Average</p>
          <p className="mt-2 font-display text-2xl">{data.average == null ? "—" : `${data.average}%`}</p>
        </div>
        <div>
          <p className="kpi-label">Automatic performance score</p>
          <p className="mt-2 font-display text-2xl">{data.automatic_score == null ? "—" : `${data.automatic_score}%`}</p>
          <Link href="/admin/performance" className="text-sm text-brand hover:underline">Open the score breakdown</Link>
        </div>
      </section>
      <section className="card p-6">
        <h2 className="font-display text-lg">Score across evaluations</h2>
        {data.chart?.length ? (
          <ol className="mt-4 space-y-2">
            {data.chart.map((point: any) => (
              <li key={point.label} className="flex items-center gap-3 text-sm">
                <span className="w-28 shrink-0 text-muted-foreground">{point.label}</span>
                <span className="h-2 rounded-full bg-brand" style={{ width: `${Math.max(4, point.score)}%` }} />
                <span>{point.score}%</span>
              </li>
            ))}
          </ol>
        ) : <p className="mt-4 text-sm text-muted-foreground">No evaluations to chart yet.</p>}
      </section>
      <section className="card p-6">
        <h2 className="font-display text-lg">Latest evaluation</h2>
        {data.latest ? <EvaluationCard evaluation={data.latest} revisions={data.revisions?.[data.latest.id] || []} /> : <p className="mt-4 text-sm text-muted-foreground">No evaluation has been added yet.</p>}
        {data.latest ? (
          <div className="mt-4">
            <button type="button" className="btn-secondary" onClick={() => { setEditing(true); setScore(String(data.latest.score)); setComments(data.latest.comments || ""); }}>Edit evaluation</button>
            {editing ? (
              <form className="mt-3 space-y-2" onSubmit={async (event) => {
                event.preventDefault();
                setEditError(null);
                try {
                  await api.updateEvaluation(data.latest.id, { score: Number(score), comments, version: data.latest.version });
                  setEditing(false);
                  window.location.reload();
                } catch (err: any) {
                  setEditError(err.message || "This was updated by someone else. Refresh and try again.");
                }
              }}>
                <label className="block text-sm">Score<input className="input mt-1" value={score} onChange={(event) => setScore(event.target.value)} /></label>
                <label className="block text-sm">Shared comments<textarea className="input mt-1" value={comments} onChange={(event) => setComments(event.target.value)} /></label>
                {editError ? <p className="text-sm text-red-700" role="alert">{editError} <button type="button" className="underline" onClick={() => window.location.reload()}>Refresh</button></p> : null}
                <button type="submit" className="btn-primary">Save revision</button>
              </form>
            ) : null}
          </div>
        ) : null}
      </section>
      <section className="card p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-display text-lg">History</h2>
          <div className="flex flex-wrap gap-2">
            <input className="input" type="date" value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Show periods ending on or after" />
            <button type="button" className="btn-secondary" onClick={exportCsv}>Export CSV</button>
          </div>
        </div>
        {downloadError ? <p className="mt-2 text-sm text-red-700">{downloadError}</p> : null}
        {history.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">No earlier evaluations.</p> : null}
        <ul className="mt-4 space-y-3">
          {history.map((row: any) => (
            <li key={row.id} className="rounded-xl border border-ink/10 p-4">
              <button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 text-left" onClick={() => setOpenId(openId === row.id ? null : row.id)}>
                <span>{row.period} · {row.evaluator}</span>
                <span>{row.score}% · {changeLabel(row.change)} · {row.viewed ? "Seen" : "Unseen"}</span>
              </button>
              {openId === row.id ? <div className="mt-3"><EvaluationCard evaluation={row} revisions={data.revisions?.[row.id] || []} /></div> : null}
            </li>
          ))}
        </ul>
      </section>
      <section className="card p-6">
        <h2 className="font-display text-lg">Compare two evaluations</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <select className="input" value={left} onChange={(e) => setLeft(e.target.value ? Number(e.target.value) : "")}>
            <option value="">First evaluation</option>
            {all.map((row: any) => <option key={row.id} value={row.id}>{row.period} · {row.score}%</option>)}
          </select>
          <select className="input" value={right} onChange={(e) => setRight(e.target.value ? Number(e.target.value) : "")}>
            <option value="">Second evaluation</option>
            {all.map((row: any) => <option key={`r-${row.id}`} value={row.id}>{row.period} · {row.score}%</option>)}
          </select>
        </div>
        <button type="button" className="btn-secondary mt-3" onClick={runCompare}>Compare</button>
        {compare ? (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <EvaluationCard evaluation={compare.left} revisions={[]} />
            <EvaluationCard evaluation={compare.right} revisions={[]} />
            <p className="text-sm md:col-span-2">Score change: {changeLabel(compare.score_delta)}</p>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function EvaluationCard({ evaluation, revisions }: { evaluation: any; revisions: any[] }) {
  return (
    <article className="space-y-2 text-sm">
      <p className="font-medium">{evaluation.period} · {evaluation.evaluator}</p>
      <p>{evaluation.created_label}</p>
      <p>Score {evaluation.score}% · {band(evaluation.score)}</p>
      <p>{evaluation.viewed ? `Seen ${evaluation.viewed_at}` : "Not opened yet"}</p>
      {evaluation.strengths ? <p>Strengths: {evaluation.strengths}</p> : null}
      {evaluation.improvements ? <p>Areas to improve: {evaluation.improvements}</p> : null}
      {evaluation.goals ? <p>Goals: {evaluation.goals}</p> : null}
      {evaluation.comments ? <p>Comments: {evaluation.comments}</p> : null}
      <WorkTimeSummary summary={evaluation.work_time} stored={Boolean(evaluation.work_time)} />
      {evaluation.private_notes ? <p>Private notes: {evaluation.private_notes}</p> : null}
      {revisions.length ? (
        <ul className="mt-2 space-y-1 text-muted-foreground">
          {revisions.map((row) => <li key={row.id}>{row.created_label} · {row.editor} changed {row.summary}</li>)}
        </ul>
      ) : null}
    </article>
  );
}
