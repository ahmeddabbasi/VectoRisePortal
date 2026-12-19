"use client";

import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export function OverviewChart({ rows }: { rows: any[] }) {
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
          <CartesianGrid stroke="#e6eef5" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#536788" }} interval="preserveStartEnd" />
          <YAxis yAxisId="tasks" allowDecimals={false} width={36} tick={{ fontSize: 11, fill: "#536788" }} />
          <YAxis yAxisId="rate" orientation="right" domain={[0, 100]} unit="%" width={42} tick={{ fontSize: 11, fill: "#536788" }} />
          <Tooltip formatter={(value: number | string, name: string) => [name === "On time" ? `${value}%` : value, name]} />
          <Legend />
          <Bar yAxisId="tasks" dataKey="created" name="Created" fill="#0f7ef5" radius={[3, 3, 0, 0]} />
          <Bar yAxisId="tasks" dataKey="completed" name="Completed" fill="#0f1c2e" radius={[3, 3, 0, 0]} />
          <Bar yAxisId="tasks" dataKey="overdue" name="Overdue" fill="#d64545" radius={[3, 3, 0, 0]} />
          <Line yAxisId="rate" type="monotone" dataKey="on_time" name="On time" stroke="#0f7ef5" strokeWidth={2} dot={{ r: 3 }} connectNulls={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
