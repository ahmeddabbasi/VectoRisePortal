const KIND: Record<string, string> = {
  work: "Working",
  idle: "Idle",
  break: "Break",
  legacy: "Legacy method",
};

const TONE: Record<string, string> = {
  work: "bg-[#0F7EF5]",
  idle: "bg-[#8aa0b5]",
  break: "bg-[#0F1C2E]",
  legacy: "bg-[#c5d0da]",
};

export function ShiftTimeline({ segments }: { segments: any[] }) {
  const total = segments.reduce((sum, row) => sum + Math.max(1, row.minutes || 0), 0) || 1;
  if (!segments.length) return <p className="text-sm text-muted-foreground">No time segments for this shift.</p>;
  return (
    <div className="space-y-2">
      <div className="flex h-4 overflow-hidden rounded-full" role="img" aria-label="Shift timeline of working, idle, and break">
        {segments.map((row, index) => (
          <span
            key={`${row.started_at}-${index}`}
            className={TONE[row.kind] || "bg-[#c5d0da]"}
            style={{ width: `${Math.max(2, ((row.minutes || 1) / total) * 100)}%` }}
            title={`${KIND[row.kind] || row.kind}: ${row.started_pkt} to ${row.ended_pkt}`}
          />
        ))}
      </div>
      <ul className="space-y-1 text-xs text-muted-foreground">
        {segments.map((row, index) => (
          <li key={`${row.started_at}-label-${index}`}>
            {KIND[row.kind] || row.kind} · {row.started_pkt} to {row.ended_pkt} PKT · {row.minutes} min
            {row.legacy ? " · legacy method" : ""}
          </li>
        ))}
      </ul>
    </div>
  );
}
