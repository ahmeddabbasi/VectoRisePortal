"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { KpiGrid } from "@/components/KpiGrid";
import { PageHeader } from "@/components/PageHeader";
import { KpiSkeleton } from "@/components/InlineSkeleton";
import { StatusBadge } from "@/components/StatusBadge";
import { RuleViolationAlert } from "@/components/RuleViolationAlert";
import { ProfilePhoto } from "@/components/ProfilePhoto";
import { WorkClock } from "@/components/WorkClock";
import { api } from "@/lib/api";
import { getApiError, type ViolationDetail } from "@/lib/violations";
import { useApiQuery } from "@/lib/useApiQuery";

export default function EmployeeDashboardPage() {
  const { data, error, setData, retry } = useApiQuery(
    () => api.employeeDashboard(),
    () => api.getCached("/api/employee/dashboard"),
  );
  const [loading, setLoading] = useState(false);
  const [alert, setAlert] = useState<ViolationDetail | null>(null);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      api.employeeDashboard().then(setData).catch(() => undefined);
    };
    const onPresence = (event: Event) => {
      const snapshot = (event as CustomEvent).detail;
      setData((current: any) => (current ? { ...current, presence: snapshot } : current));
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("presence-snapshot", onPresence);
    window.addEventListener("evaluation-viewed", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("presence-snapshot", onPresence);
      window.removeEventListener("evaluation-viewed", refresh);
    };
  }, [setData]);

  async function handleCheckIn() {
    if (loading || !data) return;
    const previous = data;
    setLoading(true);
    setAlert(null);
    setData({
      ...data,
      is_checked_in: true,
      checkout_block: null,
      attendance_text: "Checked in",
      pending_time: true,
      provisional_at: new Date().toISOString(),
      presence: { ...(data.presence || {}), status: "working", anchor_at: new Date().toISOString(), worked_seconds: data.presence?.worked_seconds || 0 },
    });
    try {
      const result = await api.checkIn();
      const refreshed = await api.employeeDashboard();
      setData({ ...refreshed, pending_time: false });
      if (result?.notice) setAlert(result.notice);
    } catch (err) {
      setData(previous);
      const { violation, message } = getApiError(err);
      if (violation) setAlert(violation);
      else setAlert({ code: "check_in_failed", title: "Check-in did not finish", message: message || "Please try again.", severity: "error", steps: ["Try Check In again."] });
    } finally {
      setLoading(false);
    }
  }

  async function handleCheckOut() {
    if (loading || !data) return;
    const previous = data;
    setLoading(true);
    setAlert(null);
    setData({
      ...data,
      is_checked_in: false,
      attendance_text: "Checked out",
      pending_time: true,
      provisional_at: new Date().toISOString(),
      presence: { ...(data.presence || {}), status: "checked_out" },
    });
    try {
      const result = await api.checkOut();
      const refreshed = await api.employeeDashboard();
      setData({ ...refreshed, pending_time: false });
      if (result?.notice) setAlert(result.notice);
    } catch (err) {
      setData(previous);
      const { violation, message } = getApiError(err);
      if (violation) setAlert(violation);
      else setAlert({ code: "check_out_failed", title: "Check-out did not finish", message: message || "Please try again.", severity: "error", steps: ["Try Check Out again."] });
    } finally {
      setLoading(false);
    }
  }

  async function handleBreak(action: "start" | "end") {
    if (loading || !data) return;
    const previous = data;
    setLoading(true);
    setData({
      ...data,
      presence: { ...(data.presence || {}), status: action === "start" ? "on_break" : "working", anchor_at: new Date().toISOString() },
    });
    try {
      const snapshot = await api.presenceBreak(action);
      setData({ ...data, presence: snapshot });
    } catch (err) {
      setData(previous);
      const { message } = getApiError(err);
      setAlert({ code: "break_failed", title: "Break did not update", message: message || "Please try again.", severity: "error", steps: ["Try again."] });
    } finally {
      setLoading(false);
    }
  }

  const attendance = data?.attendance || {};
  const tasks = data?.tasks || {};
  const tasksToday = data?.tasks_today || [];
  const schedule = data?.scheduled_label || "";
  const headline = data?.attendance_text || "Not checked in";
  const scheduleRepeated = Boolean(schedule) && headline.replace(/\s*PKT$/i, "").trim() === schedule.trim();

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Employee"
        title={`Welcome, ${data?.employee?.name || "Team Member"}`}
        description={data ? `Today is ${data.date}. Track attendance, tasks, and performance.` : "Loading your dashboard..."}
        action={data?.employee ? <ProfilePhoto url={data.employee.profile_photo_url} name={data.employee.name} /> : null}
      />

      {!data && error ? (
        <div className="card space-y-3 p-6" role="alert">
          <p className="text-sm text-red-700">{error}</p>
          <button type="button" className="btn-secondary" onClick={retry}>Retry</button>
        </div>
      ) : null}

      {!data && !error ? (
        <>
          <div className="card h-28 animate-pulse rounded-2xl bg-black/[0.03]" />
          <KpiSkeleton count={4} />
        </>
      ) : null}

      {alert ? <RuleViolationAlert violation={alert} onDismiss={() => setAlert(null)} /> : null}

      {data ? <div className="card p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="kpi-label">Attendance Status</p>
            <div className="mt-2 flex items-center gap-3">
              {attendance.id ? <StatusBadge status={attendance.status} /> : null}
              <span className="text-sm text-muted-foreground">
                {scheduleRepeated ? "Not checked in" : headline}
                {data.pending_time ? " · Pending confirmation" : ""}
                {data.attendance_detail ? ` · ${data.attendance_detail}` : ""}
              </span>
            </div>
            {schedule ? <p className="mt-2 text-sm text-muted-foreground">{schedule} PKT</p> : null}
            {data.hours_label ? <p className="mt-1 text-sm">{data.hours_label}</p> : null}
            {data.is_checked_in && data.presence?.status === "working" ? (
              <p className="mt-1 text-sm text-muted-foreground">Next visit due in {Math.max(1, Math.ceil((data.presence.next_visit_seconds || 0) / 60))} min</p>
            ) : null}
            {data.is_checked_in ? <p className="mt-1 text-xs text-muted-foreground">Visiting the portal every {data.presence?.window_minutes || 45} minutes keeps your clock running.</p> : null}
            {data.checkout_block ? <p className="mt-2 text-sm text-red-700">{data.checkout_block.message}</p> : null}
          </div>
          <div className="flex gap-3">
            {data.schedule_state && data.schedule_state.can_check_in === false ? (
              <Link href="/employee/schedule" className="btn-primary">{data.schedule_state.state === "rejected" ? "Edit schedule" : "Set schedule"}</Link>
            ) : null}
            {data.schedule_state?.can_check_in !== false && !data.checkout_block && !data.is_checked_in && !attendance.check_out_at ? (
              <button className="btn-primary" onClick={handleCheckIn} disabled={loading} aria-busy={loading}>Check In</button>
            ) : null}
            {data.is_checked_in ? (
              <button className="btn-secondary" onClick={handleCheckOut} disabled={loading} aria-busy={loading}>Check Out</button>
            ) : null}
            {data.is_checked_in && data.presence?.status !== "on_break" ? (
              <button className="btn-secondary" onClick={() => handleBreak("start")} disabled={loading}>Start break</button>
            ) : null}
            {data.is_checked_in && data.presence?.status === "on_break" ? (
              <button className="btn-secondary" onClick={() => handleBreak("end")} disabled={loading}>End break</button>
            ) : null}
          </div>
        </div>
        {data.is_checked_in || attendance.check_out_at ? <WorkClock presence={data.presence} /> : null}
      </div> : null}

      {data ? <KpiGrid
        items={[
          { label: "Tasks Due Today", value: tasks.due_today ?? 0 },
          { label: "Completed", value: tasks.completed ?? 0 },
          { label: "Pending", value: tasks.pending ?? 0 },
          { label: "Overdue", value: tasks.overdue ?? 0 },
        ]}
      /> : null}

      {data ? (
        <section className="card p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg">Today&apos;s Tasks</h2>
            <Link href="/employee/tasks" className="text-sm text-brand hover:underline">
              View all tasks
            </Link>
          </div>
          {tasksToday.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">No tasks due today. You&apos;re all caught up.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {tasksToday.map((task: any) => (
                <li key={task.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink/10 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{task.title}</p>
                    {task.description ? (
                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{task.description}</p>
                    ) : null}
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <StatusBadge status={task.display_status || task.status} />
                      {task.late_label ? <span className="text-xs text-muted-foreground">{task.late_label}</span> : null}
                      <span className="rounded-full bg-ink/5 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                        {task.priority}
                      </span>
                      {task.progress > 0 ? (
                        <span className="text-xs text-muted-foreground">{task.progress}% complete</span>
                      ) : null}
                    </div>
                  </div>
                  <Link href="/employee/tasks" className="btn-secondary shrink-0 text-xs">
                    Open
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {data ? (
        <section className="card p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg">Latest evaluation</h2>
            {data.latest_evaluation?.updated ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-950">Updated</span> : data.latest_evaluation?.unread ? <span className="rounded-full bg-brand px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">New</span> : null}
          </div>
          {data.latest_evaluation ? (
            <div className="mt-4">
              <p className="font-medium">{data.latest_evaluation.evaluator} · {data.latest_evaluation.period}</p>
              <p className="mt-1 text-sm text-muted-foreground">{data.latest_evaluation.created_label}</p>
              <p className="mt-2 text-sm">Score {data.latest_evaluation.score}%</p>
              {data.latest_evaluation.excerpt ? <p className="mt-1 text-sm text-muted-foreground">{data.latest_evaluation.excerpt}</p> : null}
              <Link href={`/employee/performance?evaluation=${data.latest_evaluation.id}`} className="btn-secondary mt-4 inline-flex">View evaluation</Link>
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">No evaluation has been added yet.</p>
          )}
        </section>
      ) : null}

      {data?.notifications?.length ? (
        <section className="card p-6">
          <h2 className="font-display text-lg">Notifications</h2>
          <ul className="mt-4 space-y-3">
            {data.notifications.map((n: any) => (
              <li key={n.id} className="rounded-xl border border-ink/10 p-3">
                <p className="font-medium">{n.title}</p>
                <p className="text-sm text-muted-foreground">{n.message}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
