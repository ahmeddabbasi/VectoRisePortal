import { pktDateISO } from "@/lib/time";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function getMonday(d = new Date()) {
  const iso = pktDateISO(d);
  const [year, month, day] = iso.split("-").map(Number);
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Karachi", weekday: "short" }).format(d);
  const index = Math.max(0, WEEKDAYS.indexOf(weekday));
  return new Date(Date.UTC(year, month - 1, day - index, -5, 0, 0));
}

export function formatDateISO(d: Date) {
  return pktDateISO(d);
}

export function addDays(d: Date, days: number) {
  const next = new Date(d);
  next.setDate(next.getDate() + days);
  return next;
}

export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
