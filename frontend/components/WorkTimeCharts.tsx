"use client";

import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatChartDay } from "@/lib/time";

export function WorkTimeCharts({ chart }: { chart: any[] }) {
  return (
    <>
      <section className="card p-4">
        <h2 className="font-display text-lg">Worked, idle, and break</h2>
        <div className="mt-4 h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart || []}>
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
            <LineChart data={chart || []}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" tickFormatter={formatChartDay} />
              <YAxis domain={[0, 100]} />
              <Tooltip />
              <Line type="monotone" dataKey="working_percent" name="Working %" stroke="#0F7EF5" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>
    </>
  );
}
