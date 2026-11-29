import { relativePkt } from "@/lib/time";

export function percent(rate: number | null | undefined) {
  if (rate === null || rate === undefined || Number.isNaN(rate)) return "N/A";
  return `${(rate * 100).toFixed(1)}%`;
}

export function days(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) return "N/A";
  return `${value.toFixed(1)} days`;
}

export function rating(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) return "N/A";
  return value.toFixed(1);
}

export function when(iso: string | null | undefined) {
  return relativePkt(iso);
}

export function queryString(params: Record<string, string | number | null | undefined>) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
  });
  const text = query.toString();
  return text ? `?${text}` : "";
}
