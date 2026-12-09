"use client";

import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatChartDay } from "@/lib/time";

function ChartCard({ title, summary, children }: { title: string; summary: string; children: React.ReactNode }) {
  return (
    <section className="card p-4">
      <h2 className="font-display text-lg">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{summary}</p>
      <div className="mt-3 h-64">{children}</div>
    </section>
  );
}

export function AttendanceCharts({ days }: { days: any[] }) {
  if (!days.length) return <p className="text-sm text-muted-foreground">No attendance in this period.</p>;
  const rows = days.map((day) => ({ ...day, label: formatChartDay(day.date) }));
  const present = rows.reduce((sum, day) => sum + day.on_time + day.late, 0);
  const onTime = rows.reduce((sum, day) => sum + day.on_time, 0);
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <ChartCard title="Daily attendance" summary={`${present} present or late days in this period. On time, late, absent, leave, and off are labeled.`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows}>
            <CartesianGrid stroke="#e6eef5" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} label={{ value: "People", angle: -90, position: "insideLeft", fontSize: 11 }} />
            <Tooltip />
            <Legend />
            <Bar dataKey="on_time" name="On time" stackId="status" fill="#0f7ef5" />
            <Bar dataKey="late" name="Late" stackId="status" fill="#f5b942" />
            <Bar dataKey="absent" name="Absent" stackId="status" fill="#d64545" />
            <Bar dataKey="leave" name="Leave" stackId="status" fill="#7aa2c4" />
            <Bar dataKey="off" name="Off" stackId="status" fill="#c5d2de" />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
      <ChartCard title="Punctuality" summary={present ? `${Math.round((onTime / present) * 100)}% of attended days were on time.` : "No attended days in this period."}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows}>
            <CartesianGrid stroke="#e6eef5" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} />
            <YAxis unit="%" domain={[0, 100]} tick={{ fontSize: 11 }} />
            <Tooltip />
            <Line type="monotone" dataKey="punctuality" name="Punctuality %" stroke="#0f7ef5" strokeWidth={2} dot={false} connectNulls />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>
      <ChartCard title="Worked and scheduled hours" summary="Minutes worked compared with the scheduled shift on each day.">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows}>
            <CartesianGrid stroke="#e6eef5" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} label={{ value: "Minutes", angle: -90, position: "insideLeft", fontSize: 11 }} />
            <Tooltip />
            <Legend />
            <Bar dataKey="worked_minutes" name="Worked min" fill="#0f7ef5" />
            <Bar dataKey="scheduled_minutes" name="Scheduled min" fill="#9db7cc" />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
      <ChartCard title="Check-in against the scheduled start" summary="Average minutes after the scheduled start. A negative number is early.">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows}>
            <CartesianGrid stroke="#e6eef5" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} label={{ value: "Minutes", angle: -90, position: "insideLeft", fontSize: 11 }} />
            <Tooltip />
            <Bar dataKey="check_in_offset_avg" name="Minutes from start" fill="#0f1c2e" />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
      <ChartCard title="Idle and break" summary="Idle time is automatic. Break time is the manual allowance.">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows}>
            <CartesianGrid stroke="#e6eef5" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} label={{ value: "Minutes", angle: -90, position: "insideLeft", fontSize: 11 }} />
            <Tooltip />
            <Legend />
            <Bar dataKey="idle_minutes" name="Idle min" stackId="time" fill="#f5b942" />
            <Bar dataKey="break_minutes" name="Break min" stackId="time" fill="#0f7ef5" />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  );
}
