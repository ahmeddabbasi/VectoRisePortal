"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { api } from "@/lib/api";
import { pktDateISO } from "@/lib/time";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function ScheduleReview({ eyebrow }: { eyebrow: string }) {
  const [week, setWeek] = useState(pktDateISO());
  const [search, setSearch] = useState("");
  const [board, setBoard] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.scheduleBoard({ week, search: search.trim() || undefined })
      .then(setBoard)
      .catch((err) => setError(err.message));
  }, [week, search]);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={eyebrow} title="Schedule review" description="Approved shifts for the Pakistan week. A pending schedule is tagged until it is approved." />
      <div className="card grid gap-3 p-4 md:grid-cols-2">
        <label className="text-sm">Week of
          <input className="input mt-1" type="date" value={week} onChange={(event) => setWeek(event.target.value)} />
        </label>
        <label className="text-sm">Search
          <input className="input mt-1" value={search} placeholder="Employee name" onChange={(event) => setSearch(event.target.value)} />
        </label>
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {!board ? <div className="card h-40 animate-pulse" /> : (
        <>
          <div className="card overflow-x-auto p-4">
            <table className="w-full min-w-[48rem] text-left text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th className="py-2">Employee</th>
                  {DAYS.map((day) => <th key={day}>{day}</th>)}
                </tr>
              </thead>
              <tbody>
                {board.employees.map((person: any) => (
                  <tr key={person.employee_id} className="border-t border-[#cfdce7]">
                    <td className="py-2 pr-3">
                      {person.employee_name}
                      {person.pending ? <span className="ml-2 text-xs">Pending</span> : null}
                      {person.status === "missing" ? <span className="ml-2 text-xs">No schedule</span> : null}
                    </td>
                    {person.days.map((day: any) => (
                      <td key={day.date} className="py-2 pr-2">{day.label}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <section className="card p-4">
            <h2 className="font-display text-lg">Who is scheduled, by hour</h2>
            <p className="mt-1 text-sm text-muted-foreground">Each bar is the number of people with an approved or pending shift covering that hour.</p>
            <div className="mt-3 flex items-end gap-1 overflow-x-auto">
              {board.overlap.map((slot: any) => (
                <div key={slot.hour} className="flex w-6 flex-col items-center">
                  <span className="text-[10px]">{slot.people || ""}</span>
                  <div className="w-3 rounded-sm bg-[#0f7ef5]" style={{ height: `${8 + slot.people * 14}px` }} />
                  <span className="text-[10px] text-muted-foreground">{slot.hour}</span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

export default function ScheduleReviewPage() {
  return <ScheduleReview eyebrow="Admin" />;
}
