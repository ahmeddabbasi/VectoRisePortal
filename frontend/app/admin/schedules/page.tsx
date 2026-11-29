"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/api";
import { getApiError } from "@/lib/violations";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function AdminSchedulesPage() {
  const [queue, setQueue] = useState<any | null>(null);
  const [missing, setMissing] = useState<any | null>(null);
  const [preview, setPreview] = useState<any | null>(null);
  const [holidays, setHolidays] = useState<any[]>([]);
  const [holidayDate, setHolidayDate] = useState("");
  const [holidayName, setHolidayName] = useState("");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<number[]>([]);

  async function load() {
    try {
      const [pending, absent, holidayRows] = await Promise.all([
        api.weeklyQueue(),
        api.missingSchedules(),
        api.holidays(),
      ]);
      setQueue(pending);
      setMissing(absent);
      setHolidays(holidayRows);
      setError(null);
    } catch (err) {
      setError(getApiError(err).message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function approve(id: number) {
    setMessage(null);
    await api.approveWeeklySchedule(id);
    setMessage("Approved. It takes effect from today onward.");
    await load();
  }

  async function reject(id: number) {
    if (!note.trim()) {
      setMessage("A rejection reason is required.");
      return;
    }
    await api.rejectWeeklySchedule(id, note.trim());
    setNote("");
    setMessage("Rejected. The employee can edit and resubmit.");
    await load();
  }

  async function bulk() {
    if (!window.confirm(`Approve ${selected.length} schedules?`)) return;
    await api.bulkApproveSchedules(selected);
    setSelected([]);
    setMessage("Approved.");
    await load();
  }

  async function showPreview() {
    setPreview(await api.schedulePreview());
  }

  async function createDefaults() {
    if (!preview) return;
    if (!window.confirm(`Create the default week for ${preview.employees.length} employees? Check-in stays open until you turn enforcement on.`)) return;
    const result = await api.createDefaultSchedules();
    setMessage(`Created ${result.created.length} schedules. Enforcement is still off.`);
    setPreview(null);
    await load();
  }

  if (!queue && !error) return <PageSkeleton />;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Admin"
        title="Schedule approvals"
        description="Approve next week's hours. Check-in enforcement stays off until you enable it in Workforce Settings."
      />
      {error ? (
        <div className="card space-y-3 p-6">
          <p className="text-sm">{error}</p>
          <button type="button" className="btn-secondary" onClick={load}>Try again</button>
        </div>
      ) : null}
      {message ? <p className="text-sm text-brand">{message}</p> : null}
      {queue ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg">{queue.count} waiting</h2>
            {selected.length ? <button type="button" className="btn-primary" onClick={bulk}>Approve selected</button> : null}
          </div>
          {queue.items.length === 0 ? <p className="text-sm text-muted-foreground">No schedules are waiting.</p> : null}
          {queue.items.map((item: any) => (
            <article key={item.schedule_id} className="card space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-medium">{item.employee_name}</p>
                  <p className="text-sm text-muted-foreground">Week of {item.week_start} PKT</p>
                </div>
                <div className="flex items-center gap-2">
                  {item.is_late_submission ? <StatusBadge status="late" /> : null}
                  <input
                    type="checkbox"
                    aria-label={`Select ${item.employee_name}`}
                    checked={selected.includes(item.schedule_id)}
                    onChange={(event) => setSelected((current) => event.target.checked ? [...current, item.schedule_id] : current.filter((id) => id !== item.schedule_id))}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                {item.days.map((day: any) => (
                  <div key={day.work_date} className="rounded-lg border border-ink/10 p-2 text-xs">
                    <p className="font-medium">{DAYS[day.weekday]}</p>
                    <p>{day.is_working_day ? `${day.start_time}–${day.end_time}` : "Off"}</p>
                  </div>
                ))}
              </div>
              {item.diff?.length ? (
                <ul className="text-sm text-muted-foreground">
                  {item.diff.map((change: any) => (
                    <li key={change.work_date}>{change.work_date}: {change.before} → {change.after}</li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted-foreground">Same shape as the previous approved week, or this is the first one.</p>}
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-primary" onClick={() => approve(item.schedule_id)}>Approve</button>
                <button type="button" className="btn-secondary" onClick={() => reject(item.schedule_id)}>Reject</button>
              </div>
            </article>
          ))}
          <textarea className="input min-h-20 w-full" placeholder="Reason, required when rejecting" value={note} onChange={(event) => setNote(event.target.value)} />
        </section>
      ) : null}
      {missing ? (
        <section className="card space-y-3 p-6">
          <h2 className="font-display text-lg">No schedule for the week of {missing.week_start}</h2>
          <p className="text-sm text-muted-foreground">{missing.employees.length} employees have neither a submission nor an approval.</p>
          <ul className="space-y-1 text-sm">
            {missing.employees.map((person: any) => <li key={person.employee_id}>{person.name}</li>)}
          </ul>
          <button type="button" className="btn-secondary" onClick={async () => { const result = await api.remindSchedules(); setMessage(`Reminder sent to ${result.sent} people.`); }}>Send reminder</button>
        </section>
      ) : null}
      <section className="card space-y-3 p-6">
        <h2 className="font-display text-lg">Default week</h2>
        <p className="text-sm text-muted-foreground">Monday to Friday, 9:00 AM to 5:00 PM PKT, for employees who do not have one. This does not turn enforcement on.</p>
        <button type="button" className="btn-secondary" onClick={showPreview}>Preview</button>
        {preview ? (
          <div className="space-y-2 text-sm">
            <p>{preview.employees.length} employees · week of {preview.week_start}</p>
            <button type="button" className="btn-primary" onClick={createDefaults}>Create these schedules</button>
          </div>
        ) : null}
      </section>
      <section className="card space-y-3 p-6">
        <h2 className="font-display text-lg">Holidays (PKT dates)</h2>
        <div className="flex flex-wrap gap-2">
          <input type="date" className="input" value={holidayDate} onChange={(event) => setHolidayDate(event.target.value)} />
          <input className="input" placeholder="Name" value={holidayName} onChange={(event) => setHolidayName(event.target.value)} />
          <button
            type="button"
            className="btn-secondary"
            onClick={async () => {
              if (!holidayDate || !holidayName.trim()) return;
              await api.saveHoliday({ date: holidayDate, name: holidayName.trim() });
              setHolidayName("");
              await load();
            }}
          >
            Save holiday
          </button>
        </div>
        <ul className="text-sm">
          {holidays.map((holiday) => <li key={holiday.id}>{holiday.date} · {holiday.name}</li>)}
        </ul>
      </section>
    </div>
  );
}
