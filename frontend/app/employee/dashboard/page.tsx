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
  const { data, setData } = useApiQuery(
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
      setData((current: any) => current ? { ...current, presence: snapshot } : current);
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("presence-snapshot", onPresence);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("presence-snapshot", onPresence);
    };
  }, [setData]);

  async function handleCheckIn() {
    setLoading(true);
    setAlert(null);
    try {
      if (data) {
        setData({
          ...data,
          is_checked_in: true,
          checkout_block: null,
          presence: { ...(data.presence || {}), status: "working", anchor_at: new Date().toISOString() },
        });
      }
      const result = await api.checkIn();
      const refreshed = await api.employeeDashboard();
      setData(refreshed);
      if (result?.notice) setAlert(result.notice);
    } catch (err) {
      const { violation } = getApiError(err);
      if (violation) setAlert(violation);
    } finally {
      setLoading(false);
    }
  }

  async function handleCheckOut() {
    setLoading(true);
    setAlert(null);
    try {
      const result = await api.checkOut();
      const refreshed = await api.employeeDashboard();
      setData(refreshed);
      if (result?.notice) setAlert(result.notice);
    } catch (err) {
      const { violation } = getApiError(err);
      if (violation) setAlert(violation);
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

      {!data ? (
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
              <button className="btn-primary" onClick={handleCheckIn} disabled={loading}>Check In</button>
            ) : null}
            {data.is_checked_in ? (
              <button className="btn-secondary" onClick={handleCheckOut} disabled={loading}>Check Out</button>
            ) : null}
            {data.is_checked_in && data.presence?.status !== "on_break" ? (
              <button className="btn-secondary" onClick={() => api.presenceBreak("start").then(() => api.employeeDashboard().then(setData))} disabled={loading}>Start break</button>
            ) : null}
            {data.is_checked_in && data.presence?.status === "on_break" ? (
              <button className="btn-secondary" onClick={() => api.presenceBreak("end").then(() => api.employeeDashboard().then(setData))} disabled={loading}>End break</button>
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
                      <StatusBadge status={task.status} />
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
