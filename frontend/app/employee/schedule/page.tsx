"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { StatusBadge } from "@/components/StatusBadge";
import { usePortalStatus } from "@/contexts/PortalStatusContext";
import { api } from "@/lib/api";
import { getApiError } from "@/lib/violations";

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

type DayForm = {
  work_date: string;
  weekday: number;
  is_working_day: boolean;
  start_time: string;
  end_time: string;
};

function asDays(rows: any[]): DayForm[] {
  return rows.map((day) => ({
    work_date: day.work_date,
    weekday: day.weekday,
    is_working_day: Boolean(day.is_working_day),
    start_time: day.start_time || "09:00",
    end_time: day.end_time || "17:00",
  }));
}

function WeekEditor({
  week,
  today,
  onSubmitted,
}: {
  week: any;
  today: string;
  onSubmitted: () => Promise<void>;
}) {
  const [days, setDays] = useState<DayForm[]>(asDays(week.days || []));
  const [seconds, setSeconds] = useState(Number(week.seconds_remaining || 0));
  const [message, setMessage] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDays(asDays(week.days || []));
    setSeconds(Number(week.seconds_remaining || 0));
  }, [week]);

  useEffect(() => {
    const timer = window.setInterval(() => setSeconds((value) => value - 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  function update(index: number, patch: Partial<DayForm>) {
    setDays((current) => current.map((day, item) => (item === index ? { ...day, ...patch } : day)));
  }

  async function submit() {
    setSaving(true);
    setMessage(null);
    setErrors({});
    try {
      await api.submitWeeklySchedule({
        week_start: week.week_start,
        days: days.map((day) => ({
          work_date: day.work_date,
          is_working_day: day.is_working_day,
          start_time: day.is_working_day ? day.start_time : null,
          end_time: day.is_working_day ? day.end_time : null,
        })),
      });
      setMessage(week.past_deadline ? "Submitted. This one is marked late." : "Submitted for approval.");
      await onSubmitted();
    } catch (error) {
      const parsed = getApiError(error);
      const extra = (error as { violation?: { errors?: { work_date: string; message: string }[] } }).violation?.errors || [];
      setErrors(Object.fromEntries(extra.map((item) => [item.work_date, item.message])));
      setMessage(parsed.message);
    } finally {
      setSaving(false);
    }
  }

  async function withdraw() {
    if (!week.schedule_id) return;
    setSaving(true);
    setMessage(null);
    try {
      await api.withdrawWeeklySchedule(week.schedule_id);
      setMessage("Withdrawn. You can edit and submit again.");
      await onSubmitted();
    } catch (error) {
      setMessage(getApiError(error).message);
    } finally {
      setSaving(false);
    }
  }

  const hours = days.reduce((total, day) => {
    if (!day.is_working_day) return total;
    const [sh, sm] = day.start_time.split(":").map(Number);
    const [eh, em] = day.end_time.split(":").map(Number);
    return total + Math.max(eh * 60 + em - (sh * 60 + sm), 0);
  }, 0);
  const workingCount = days.filter((day) => day.is_working_day).length;
  const countdown = seconds > 0 ? `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m` : "Deadline passed";

  return (
    <section className="card space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg">Week of {week.week_start} <span className="text-sm text-muted-foreground">PKT</span></h2>
          <p className="text-sm text-muted-foreground">Due {week.deadline_label} PKT · {countdown}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={week.status === "not_submitted" ? "draft" : week.status} />
          {week.is_late_submission ? <StatusBadge status="late" /> : null}
        </div>
      </div>
      <p className="text-sm">{workingCount} days, {Math.floor(hours / 60)}h {hours % 60}m</p>
      {week.review_note ? <p className="text-sm text-amber-800">{week.review_note}</p> : null}
      {message ? <p className="text-sm text-brand">{message}</p> : null}
      <div className="space-y-3">
        {days.map((day, index) => {
          const past = day.work_date < today;
          return (
            <div key={day.work_date} className="grid gap-2 rounded-xl border border-ink/10 p-3 md:grid-cols-[8rem_7rem_1fr_1fr] md:items-center">
              <div>
                <p className="font-medium">{DAY_NAMES[day.weekday]}</p>
                <p className="text-xs text-muted-foreground">{day.work_date}</p>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={day.is_working_day}
                  disabled={!week.editable || past}
                  onChange={(event) => update(index, { is_working_day: event.target.checked })}
                />
                {day.is_working_day ? "Working" : "Off"}
              </label>
              <input
                aria-label={`${DAY_NAMES[day.weekday]} start`}
                type="time"
                step={300}
                className="input"
                value={day.start_time}
                disabled={!week.editable || past || !day.is_working_day}
                onChange={(event) => update(index, { start_time: event.target.value })}
              />
              <input
                aria-label={`${DAY_NAMES[day.weekday]} end`}
                type="time"
                step={300}
                className="input"
                value={day.end_time}
                disabled={!week.editable || past || !day.is_working_day}
                onChange={(event) => update(index, { end_time: event.target.value })}
              />
              {errors[day.work_date] ? <p className="text-sm text-red-700 md:col-span-4">{errors[day.work_date]}</p> : null}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-2">
        {week.editable ? (
          <button type="button" className="btn-primary" onClick={submit} disabled={saving}>
            {week.status === "rejected" ? "Edit and resubmit" : "Submit schedule"}
          </button>
        ) : null}
        {week.status === "pending" ? (
          <button type="button" className="btn-secondary" onClick={withdraw} disabled={saving}>Withdraw</button>
        ) : null}
      </div>
    </section>
  );
}

export default function EmployeeSchedulePage() {
  const { notificationUnread } = usePortalStatus();
  const [page, setPage] = useState<any | null>(() => api.peek("/api/employee/weekly-schedule"));
  const [error, setError] = useState<string | null>(null);

  async function load(fresh = false) {
    const cached = api.peek<any>("/api/employee/weekly-schedule");
    if (cached) setPage(cached);
    try {
      setPage(await api.weeklySchedule(fresh || !cached));
      setError(null);
    } catch (err) {
      if (!cached) setError(getApiError(err).message);
    }
  }

  useEffect(() => {
    load(true);
    const onFocus = () => {
      if (!document.hidden) load(true);
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [notificationUnread]);

  if (!page && !error) return <PageSkeleton />;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Employee"
        title="My Weekly Schedule"
        description="Submit next week before Sunday 9:00 PM PKT. An admin approves it before it takes effect."
      />
      {error ? (
        <div className="card space-y-3 p-6">
          <p className="text-sm">{error}</p>
          <button type="button" className="btn-secondary" onClick={() => load(true)}>Try again</button>
        </div>
      ) : null}
      {page ? (
        <>
          <WeekEditor week={{ ...page.current_week, editable: false, locked: true }} today={page.today} onSubmitted={load} />
          <WeekEditor week={page.next_week} today={page.today} onSubmitted={load} />
        </>
      ) : null}
    </div>
  );
}
