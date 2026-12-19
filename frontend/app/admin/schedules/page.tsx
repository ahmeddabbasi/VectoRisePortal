"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { StatusBadge } from "@/components/StatusBadge";
import { usePortalStatus } from "@/contexts/PortalStatusContext";
import { api } from "@/lib/api";
import { useQuery } from "@/lib/useQuery";
import { getApiError } from "@/lib/violations";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const FILTERS = ["all", "pending", "approved", "rejected"] as const;

function listPath(status: string, search: string, week: string, page: number) {
  const params = new URLSearchParams({ status, page: String(page), page_size: "8" });
  if (search.trim()) params.set("search", search.trim());
  if (week) params.set("week", week);
  return `/api/hrm/weekly-schedules?${params.toString()}`;
}

export default function AdminSchedulesPage() {
  const { setSchedulePending } = usePortalStatus();
  const [status, setStatus] = useState<(typeof FILTERS)[number]>("all");
  const [search, setSearch] = useState("");
  const [week, setWeek] = useState("");
  const [page, setPage] = useState(1);
  const [missing, setMissing] = useState<any | null>(null);
  const [preview, setPreview] = useState<any | null>(null);
  const [holidays, setHolidays] = useState<any[]>([]);
  const [holidayDate, setHolidayDate] = useState("");
  const [holidayName, setHolidayName] = useState("");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [busy, setBusy] = useState<number | "bulk" | null>(null);
  const [overlay, setOverlay] = useState<any | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [shiftStart, setShiftStart] = useState("09:00");
  const [shiftEnd, setShiftEnd] = useState("17:00");
  const path = listPath(status, search, week, page);
  const query = useQuery<any>(path, (fresh) => api.weeklyList(path, fresh));
  const queue = overlay || query.data;

  useEffect(() => {
    setOverlay(null);
  }, [path, query.data]);

  useEffect(() => {
    Promise.all([api.missingSchedules(), api.holidays()])
      .then(([missingRows, holidayRows]) => {
        setMissing(missingRows);
        setHolidays(holidayRows);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (typeof queue?.pending_count === "number") setSchedulePending(queue.pending_count);
  }, [queue?.pending_count, setSchedulePending]);

  function shown(nextStatus: string, id: number, reviewNote?: string) {
    if (!queue) return;
    setOverlay({
      ...queue,
      pending_count: Math.max(0, (queue.pending_count || 0) - 1),
      items: queue.items.map((item: any) => item.schedule_id === id ? {
        ...item,
        status: nextStatus,
        reviewed_by: "You",
        reviewed_at: "Just now",
        review_note: reviewNote || item.review_note,
      } : item),
    });
  }

  async function approve(id: number) {
    if (busy || !queue) return;
    const previous = queue;
    setBusy(id);
    setActionError(null);
    setMessage(null);
    shown("approved", id);
    try {
      await api.approveWeeklySchedule(id);
      setMessage("Approved. It stays in the list below.");
      setSelected((current) => current.filter((item) => item !== id));
    } catch (err) {
      setOverlay(previous);
      setSchedulePending(previous.pending_count || 0);
      setActionError(getApiError(err).message);
    } finally {
      setBusy(null);
    }
  }

  async function reject(id: number) {
    if (busy || !queue) return;
    if (!note.trim()) {
      setActionError("A rejection reason is required.");
      return;
    }
    const previous = queue;
    const reason = note.trim();
    setBusy(id);
    setActionError(null);
    setMessage(null);
    shown("rejected", id, reason);
    try {
      await api.rejectWeeklySchedule(id, reason);
      setNote("");
      setMessage("Rejected. The employee can edit and resubmit.");
    } catch (err) {
      setOverlay(previous);
      setSchedulePending(previous.pending_count || 0);
      setActionError(getApiError(err).message);
    } finally {
      setBusy(null);
    }
  }

  async function bulk() {
    if (busy || !selected.length || !queue) return;
    if (!window.confirm(`Approve ${selected.length} schedules?`)) return;
    const previous = queue;
    setBusy("bulk");
    setActionError(null);
    setOverlay({
      ...queue,
      pending_count: Math.max(0, (queue.pending_count || 0) - selected.length),
      items: queue.items.map((item: any) => selected.includes(item.schedule_id) ? { ...item, status: "approved", reviewed_by: "You", reviewed_at: "Just now" } : item),
    });
    try {
      await api.bulkApproveSchedules(selected);
      setSelected([]);
      setMessage("Approved.");
    } catch (err) {
      setOverlay(previous);
      setSchedulePending(previous.pending_count || 0);
      setActionError(getApiError(err).message);
    } finally {
      setBusy(null);
    }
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
  }

  if (!queue && !query.error) return <PageSkeleton />;

  const items = queue?.items || [];
  const pending = items.filter((item: any) => item.status === "pending");
  const reviewed = items.filter((item: any) => item.status === "approved" || item.status === "rejected");

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Admin"
        title="Schedule approvals"
        description="Approve next week's hours. Approved and rejected schedules stay on this page."
      />
      {query.error ? (
        <div className="card space-y-3 p-6">
          <p className="text-sm">{query.error}</p>
        </div>
      ) : null}
      {actionError ? <p className="text-sm text-red-700">{actionError}</p> : null}
      {message ? <p className="text-sm text-brand">{message}</p> : null}
      <section className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((value) => (
            <button key={value} type="button" className={status === value ? "btn-primary" : "btn-secondary"} onClick={() => { setStatus(value); setPage(1); }}>
              {value[0].toUpperCase() + value.slice(1)}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <input className="input min-w-48 flex-1" placeholder="Search employee" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
          <input type="date" className="input" aria-label="Week" value={week} onChange={(event) => { setWeek(event.target.value); setPage(1); }} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg">{queue?.pending_count || 0} waiting</h2>
          {selected.length ? <button type="button" className="btn-primary" onClick={bulk} disabled={busy !== null}>Approve selected</button> : null}
        </div>
        {pending.length === 0 ? <p className="text-sm text-muted-foreground">No schedules are waiting in this view.</p> : null}
        {pending.map((item: any) => (
          <article key={item.schedule_id} className="card space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-medium">{item.employee_name}</p>
                <p className="text-sm text-muted-foreground">Week of {item.week_start} PKT</p>
              </div>
              <input
                type="checkbox"
                aria-label={`Select ${item.employee_name}`}
                checked={selected.includes(item.schedule_id)}
                onChange={(event) => setSelected((current) => event.target.checked ? [...current, item.schedule_id] : current.filter((id) => id !== item.schedule_id))}
              />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
              {item.days.map((day: any) => (
                <div key={day.work_date} className="rounded-lg border border-ink/10 p-2 text-xs">
                  <p className="font-medium">{DAYS[day.weekday]}</p>
                  <p>{day.is_working_day ? `${day.start_time}–${day.end_time}` : "Off"}</p>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-primary" disabled={busy !== null} onClick={() => approve(item.schedule_id)}>Approve</button>
              <button type="button" className="btn-secondary" disabled={busy !== null} onClick={() => reject(item.schedule_id)}>Reject</button>
            </div>
          </article>
        ))}
        <textarea className="input min-h-20 w-full" placeholder="Reason, required when rejecting" value={note} onChange={(event) => setNote(event.target.value)} />
      </section>
      <section className="space-y-3">
        <h2 className="font-display text-lg">Approved and rejected</h2>
        {reviewed.length === 0 ? <p className="text-sm text-muted-foreground">None in this view yet.</p> : null}
        <div className="space-y-2">
          {reviewed.map((item: any) => (
            <article key={item.schedule_id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="font-medium">{item.employee_name}</p>
                <p className="text-sm text-muted-foreground">Week of {item.week_start} PKT</p>
                <p className="text-sm text-muted-foreground">{item.reviewed_by || "Reviewer"} · {item.reviewed_at || "Just now"}</p>
                {item.review_note ? <p className="text-sm">{item.review_note}</p> : null}
              </div>
              <StatusBadge status={item.status} />
            </article>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="btn-secondary" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</button>
          <span className="text-sm text-muted-foreground">Page {queue?.page || page} of {queue?.pages || 1}</span>
          <button type="button" className="btn-secondary" disabled={page >= (queue?.pages || 1)} onClick={() => setPage((current) => current + 1)}>Next</button>
        </div>
      </section>
      {missing ? (
        <section className="card space-y-3 p-6">
          <h2 className="font-display text-lg">No schedule for the week of {missing.week_start}</h2>
          <p className="text-sm text-muted-foreground">{missing.employees.length} employees have neither a submission nor an approval.</p>
          <ul className="space-y-2 text-sm">
            {missing.employees.map((person: any) => (
              <li key={person.employee_id} className="flex flex-wrap items-center gap-2">
                <span>{person.name}</span>
                <button type="button" className="btn-secondary" onClick={() => setEditing(person.employee_id)}>Set schedule</button>
                {editing === person.employee_id ? (
                  <>
                    <input className="input" type="time" value={shiftStart} onChange={(event) => setShiftStart(event.target.value)} />
                    <input className="input" type="time" value={shiftEnd} onChange={(event) => setShiftEnd(event.target.value)} />
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={async () => {
                        const [year, month, day] = missing.week_start.split("-").map(Number);
                        const days = Array.from({ length: 7 }, (_, index) => {
                          const date = new Date(Date.UTC(year, month - 1, day + index));
                          const work_date = date.toISOString().slice(0, 10);
                          const working = index < 5;
                          return { work_date, is_working_day: working, start_time: working ? shiftStart : null, end_time: working ? shiftEnd : null };
                        });
                        await api.setEmployeeSchedule({
                          employee_id: person.employee_id,
                          week_start: missing.week_start,
                          days,
                          note: "Set by an admin after the Sunday deadline",
                        });
                        setEditing(null);
                        setMissing(await api.missingSchedules());
                        setMessage(`Schedule saved for ${person.name}.`);
                      }}
                    >
                      Save
                    </button>
                  </>
                ) : null}
              </li>
            ))}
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
              setHolidays(await api.holidays());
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
