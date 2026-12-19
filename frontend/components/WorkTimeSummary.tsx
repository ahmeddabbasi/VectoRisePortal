export function WorkTimeSummary({ summary, stored }: { summary: any; stored?: boolean }) {
  if (!summary) return <p className="text-sm text-muted-foreground">No work time is stored for this period yet.</p>;
  return (
    <div className="space-y-2 text-sm">
      <p className="font-medium">Work time summary{stored ? " · stored with this evaluation" : ""}</p>
      <p>{summary.arithmetic}</p>
      <p>Working {summary.working_percent == null ? "—" : `${summary.working_percent}%`} · Average day {summary.average_daily_hours ?? "—"} h · Team average {summary.team_average_daily_hours ?? "—"} h</p>
      <p>Attendance days {summary.attendance_days ?? summary.days ?? 0} · Punctuality {summary.punctuality_percent == null ? "—" : `${summary.punctuality_percent}%`}</p>
      <p className="text-muted-foreground">Worked {summary.worked_label} · Break {summary.break_label} · Idle {summary.idle_label}</p>
    </div>
  );
}
