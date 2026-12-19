const ZONE = "Asia/Karachi";

export function parseInstant(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const text = value.endsWith("Z") || /[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
}

function parts(value: Date) {
  const map = new Map(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: ZONE,
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hourCycle: "h12",
    })
      .formatToParts(value)
      .map((part) => [part.type, part.value]),
  );
  const day = map.get("day") || "";
  const month = map.get("month") || "";
  const year = map.get("year") || "";
  const hour = map.get("hour") || "";
  const minute = map.get("minute") || "00";
  const period = (map.get("dayPeriod") || "").toUpperCase();
  return { day, month, year, hour, minute, period };
}

export function formatPkt(value: string | Date | null | undefined): string {
  const date = parseInstant(value);
  if (!date) return "—";
  const item = parts(date);
  return `${item.day} ${item.month} ${item.year}, ${item.hour}:${item.minute} ${item.period}`;
}

export function formatPktTime(value: string | Date | null | undefined): string {
  const date = parseInstant(value);
  if (!date) return "—";
  const item = parts(date);
  return `${item.hour}:${item.minute} ${item.period}`;
}

export function formatPktTimeOnShift(value: string | Date | null | undefined, workDate: string | null | undefined): string {
  const label = formatPktTime(value);
  const date = parseInstant(value);
  if (!date || !workDate || label === "—") return label;
  const pktDate = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  return pktDate > workDate ? `${label} +1 day` : label;
}

export function formatPktDate(value: string | Date | null | undefined): string {
  const date = parseInstant(value);
  if (!date) return "—";
  const item = parts(date);
  return `${item.day} ${item.month} ${item.year}`;
}

export function formatChartDay(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return iso;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: ZONE }).format(new Date(Date.UTC(year, month - 1, day, 12)));
}

export function shiftPktDate(iso: string, days: number) {
  const [year, month, day] = iso.split("-").map(Number);
  const value = new Date(Date.UTC(year, month - 1, day));
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function pktMonday(iso = pktDateISO()) {
  const [year, month, day] = iso.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
  return shiftPktDate(iso, mondayOffset);
}

export function lastCompletedWeek(today = pktDateISO()) {
  return shiftPktDate(pktMonday(today), -7);
}

export function pktDateISO(value: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value);
}

export function relativePkt(value: string | Date | null | undefined) {
  const date = parseInstant(value);
  if (!date) return { label: "No activity yet", exact: "" };
  const abs = Math.abs(Math.round((Date.now() - date.getTime()) / 1000));
  const label = abs < 60 ? "just now" : abs < 3600 ? `${Math.round(abs / 60)} minutes ago` : abs < 86400 ? `${Math.round(abs / 3600)} hours ago` : `${Math.round(abs / 86400)} days ago`;
  return { label, exact: `${formatPkt(date)} PKT` };
}
