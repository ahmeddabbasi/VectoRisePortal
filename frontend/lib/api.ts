import { cacheKey, canServe, isFresh } from "@/lib/cache.mjs";
import { getStoredAuth, getToken, storeAuth } from "@/lib/auth";
import { ApiError, type ViolationDetail } from "@/lib/violations";
import { ATTEMPT_TIMEOUT_MS, createSharedWake, runWithRetry } from "@/lib/retry.mjs";
import { enqueue, newIdempotencyKey, readQueue, writeQueue } from "@/lib/mutation.mjs";

export { ApiError };
export type { ViolationDetail };

export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

let onUnauthorized: (() => void) | null = null;
export function setOnUnauthorized(cb: () => void) {
  onUnauthorized = cb;
}

export function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith("http")) return null;
  return `${API_URL}${path}`;
}

const PROFILE_FILE = /^\d+_[a-f0-9]{32}\.(jpg|jpeg|png|webp|gif)$/i;

export async function fetchAuthedMedia(path: string | null | undefined): Promise<string | null> {
  if (!path || path.startsWith("http")) return null;
  const name = path.split("/").pop()?.split("?")[0] || "";
  if (!PROFILE_FILE.test(name)) return null;
  const res = await fetch(`${API_URL}/api/media/profile/${name}`, { headers: authHeaders() });
  if (!res.ok) return null;
  return URL.createObjectURL(await res.blob());
}

export async function fetchAuthedBlob(path: string): Promise<Blob> {
  const res = await fetch(`${API_URL}${path}`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not open that file");
  return res.blob();
}

export async function downloadCsv(path: string, filename: string) {
  if (path !== "/health") await wakeApi();
  const res = await fetch(`${API_URL}${path}`, { headers: authHeaders() });
  if (!res.ok) {
    let detail = "Could not download that export";
    try {
      const body = await res.json();
      if (typeof body.detail === "string") detail = body.detail;
    } catch {
      detail = "Could not download that export";
    }
    throw new Error(detail);
  }
  const failures = Number(res.headers.get("X-Report-Failures") || "0");
  const disposition = res.headers.get("Content-Disposition") || "";
  const named = disposition.match(/filename="([^"]+)"/);
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = named?.[1] || filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return failures;
}

export async function downloadAuthedFile(path: string, filename: string) {
  if (!path.startsWith("/api/media/tasks/") && !path.startsWith("/api/media/chat/")) return;
  const res = await fetch(`${API_URL}${path}`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not open that file");
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = filename || "document";
  link.click();
  URL.revokeObjectURL(url);
}

const DEFAULT_PERIOD = "last_month";
export { DEFAULT_PERIOD };

export type Filters = {
  period?: string;
  employee?: string;
  category?: string;
  stage?: string;
  search?: string;
};

function qs(params: Record<string, string | undefined>) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v && v !== "all") query.set(k, v);
  });
  const s = query.toString();
  return s ? `?${s}` : "";
}

type CacheEntry = { freshUntil: number; holdUntil: number; data: unknown; etag?: string };
const responseCache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();
const listeners = new Set<(prefix: string) => void>();
const HOLD_MS = 30 * 60 * 1000;
let prefetchGeneration = 0;

function ownerKey(method: string, path: string) {
  const auth = getStoredAuth();
  const owner = auth ? `${auth.email}|${auth.employee_id ?? "admin"}|${auth.role}` : "anonymous";
  return cacheKey(owner, method, path);
}

function notify(prefix: string) {
  listeners.forEach((listener) => listener(prefix));
}

const STATIC_PATHS = ["/api/admin/departments", "/api/categories"];
const DASHBOARD_PATHS = ["/api/admin/dashboard", "/api/employee/dashboard"];
const LIVE_PATHS = ["/api/team"];

function cacheTtl(path: string): number {
  if (LIVE_PATHS.some((p) => path.startsWith(p)) || path.includes("/presence") || path.includes("/notifications") || path.includes("/chat")) return 8_000;
  if (STATIC_PATHS.some((p) => path.startsWith(p)) || path.startsWith("/api/admin/employees") || path.startsWith("/api/admin/settings")) return 10 * 60_000;
  if (DASHBOARD_PATHS.some((p) => path.startsWith(p))) return 15_000;
  return 45_000;
}

type FetchOptions = {
  fresh?: boolean;
  timeoutMs?: number;
  idempotent?: boolean;
};

const wake = createSharedWake();
const FRIENDLY_FAILURE = "We couldn't complete that just now. Please try again.";
const AWAKE_MS = 120_000;
let awakeUntil = 0;

function markAwake() {
  awakeUntil = Date.now() + AWAKE_MS;
}

export function wakeApi() {
  if (Date.now() < awakeUntil) return Promise.resolve();
  return wake.start(() =>
    resilientFetch("/health", { method: "GET" }, false, true).then((res) => {
      if (res.ok) markAwake();
      return res;
    }),
  );
}

async function resilientFetch(path: string, options: RequestInit, auth: boolean, idempotent: boolean) {
  try {
    return await runWithRetry(async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), ATTEMPT_TIMEOUT_MS);
      try {
        return await fetch(`${API_URL}${path}`, {
          ...options,
          signal: controller.signal,
          headers: {
            ...(auth ? authHeaders() : {}),
            ...options.headers,
          },
        });
      } finally {
        clearTimeout(timeout);
      }
    }, { idempotent });
  } catch (error) {
    const failed = error as { code?: string; name?: string };
    if (failed?.code === "retry-budget" || failed?.name === "AbortError" || error instanceof TypeError) {
      throw new Error(FRIENDLY_FAILURE);
    }
    throw error;
  }
}

const INVALIDATION_MAP: Record<string, string[]> = {
  "/api/admin/employees": ["/api/admin/employees", "/api/admin/dashboard", "/api/hrm"],
  "/api/admin/departments": ["/api/admin/departments", "/api/admin/employees"],
  "/api/admin/settings": ["/api/admin/settings"],
  "/api/admin/evaluations": ["/api/admin/evaluations", "/api/admin/performance", "/api/employee/dashboard", "/api/employee/performance"],
  "/api/employee/evaluations": ["/api/employee/evaluations", "/api/employee/dashboard", "/api/employee/performance"],
  "/api/team/reports": ["/api/admin/evaluations", "/api/employee/dashboard", "/api/employee/performance"],
  "/api/admin/announcements": ["/api/admin/announcements", "/api/chat/announcements", "/api/notifications"],
  "/api/hrm/attendance": ["/api/hrm/attendance", "/api/admin/dashboard", "/api/employee/dashboard", "/api/oversight", "/api/attendance"],
  "/api/projects": ["/api/projects"],
  "/api/hrm/exceptions": ["/api/hrm/exceptions", "/api/employee/exceptions"],
  "/api/hrm/schedules": ["/api/hrm/schedules", "/api/employee/schedule", "/api/hrm/weekly-schedules", "/api/employee/weekly-schedule"],
  "/api/hrm/weekly-schedules": [
    "/api/hrm/weekly-schedules",
    "/api/employee/weekly-schedule",
    "/api/hrm/attendance",
    "/api/employee/attendance",
    "/api/oversight",
    "/api/notifications",
    "/api/admin/dashboard",
    "/api/employee/dashboard",
  ],
  "/api/employee/weekly-schedule": ["/api/employee/weekly-schedule", "/api/hrm/weekly-schedules", "/api/notifications"],
  "/api/hrm/tasks": ["/api/hrm/tasks", "/api/employee/tasks", "/api/admin/dashboard", "/api/employee/dashboard", "/api/notifications", "/api/oversight"],
  "/api/employee/tasks": ["/api/employee/tasks", "/api/hrm/tasks", "/api/employee/dashboard", "/api/notifications"],
  "/api/admin/team-assignments": ["/api/admin/team-assignments", "/api/team", "/api/oversight"],
  "/api/employee/attendance": ["/api/employee/attendance", "/api/employee/dashboard", "/api/hrm/attendance"],
  "/api/employee/profile": ["/api/employee/profile"],
  "/api/chat": ["/api/chat"],
  "/api/notifications": ["/api/notifications"],
  "/api/sync": [
    "/api/sync",
    "/api/leads",
    "/api/dashboard",
    "/api/categories",
    "/api/settings/sources",
    "/api/reports",
    "/api/admin/dashboard",
    "/api/employees",
  ],
};

function invalidateCache(path: string) {
  const prefixes = new Set<string>();
  const clean = path.split("?")[0];
  for (const [key, targets] of Object.entries(INVALIDATION_MAP)) {
    if (clean.startsWith(key)) targets.forEach((target) => prefixes.add(target));
  }
  const parts = clean.split("/").filter(Boolean);
  if (parts.length >= 3) prefixes.add(`/${parts.slice(0, 3).join("/")}`);
  if (!prefixes.size) prefixes.add(clean);
  for (const key of [...responseCache.keys()]) {
    if ([...prefixes].some((prefix) => key.includes(prefix))) responseCache.delete(key);
  }
  prefixes.forEach((prefix) => notify(prefix));
}

function authHeaders(): HeadersInit {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function fetchJson<T>(
  path: string,
  options: RequestInit = {},
  auth = true,
  fetchOptions: FetchOptions = {},
): Promise<T> {
  const method = options.method || "GET";
  const cacheable = method === "GET";
  const key = ownerKey(method, path);
  const now = Date.now();
  const cached = responseCache.get(key);

  const start = () => {
    const request = (async () => {
      if (path !== "/health") void wakeApi();
      const headers: Record<string, string> = { "Content-Type": "application/json", ...(options.headers as Record<string, string> | undefined) };
      if (cacheable && cached?.etag && !fetchOptions.fresh) headers["If-None-Match"] = cached.etag;
      if (method !== "GET" && !headers["Idempotency-Key"]) headers["Idempotency-Key"] = newIdempotencyKey();
      const idempotent = fetchOptions.idempotent ?? (method === "GET" || Boolean(headers["Idempotency-Key"]));
      if (method !== "GET" && typeof navigator !== "undefined" && navigator.onLine === false) {
        enqueue(window.localStorage, { path, method, body: options.body || null, key: headers["Idempotency-Key"] });
        throw new Error("Saved on this device. It will send when you are back online.");
      }
      const res = await resilientFetch(path, {
        ...options,
        headers,
      }, auth, idempotent);
      if (res.status === 401 && auth) {
        onUnauthorized?.();
        throw new Error("Session expired. Please sign in again.");
      }
      if (res.status === 304 && cached) {
        markAwake();
        const freshUntil = Date.now() + cacheTtl(path);
        responseCache.set(key, { ...cached, freshUntil, holdUntil: freshUntil + HOLD_MS });
        return cached.data as T;
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const detail = err.detail;
        if (detail && typeof detail === "object" && !Array.isArray(detail) && "code" in detail) {
          const violation = detail as ViolationDetail;
          throw new ApiError(violation.message || violation.title, violation);
        }
        const message = typeof detail === "string"
          ? detail
          : Array.isArray(detail)
            ? detail.map((d: { msg?: string }) => d.msg).filter(Boolean).join(", ")
            : FRIENDLY_FAILURE;
        throw new Error(message || FRIENDLY_FAILURE);
      }
      if (res.ok) markAwake();
      if (res.status === 204) return {} as T;
      const data = await res.json();
      if (cacheable) {
        const freshUntil = Date.now() + cacheTtl(path);
        responseCache.set(key, { freshUntil, holdUntil: freshUntil + HOLD_MS, data, etag: res.headers.get("ETag") || undefined });
      }
      return data;
    })();
    if (cacheable) inflight.set(key, request.finally(() => inflight.delete(key)));
    return request;
  };

  if (cacheable && !fetchOptions.fresh && canServe(cached, now) && isFresh(cached, now)) {
    return cached?.data as T;
  }
  if (cacheable && !fetchOptions.fresh && canServe(cached, now)) {
    if (!inflight.get(key)) {
      void start().then(() => notify(path.split("?")[0])).catch(() => undefined);
    }
    return cached?.data as T;
  }
  const pending = inflight.get(key);
  if (cacheable && pending && !fetchOptions.fresh) return pending as Promise<T>;
  if (!cacheable) {
    const flightKey = `${method}|${path}|${String(options.body || "")}`;
    const flying = mutationFlight.get(flightKey);
    if (flying) return flying as Promise<T>;
    const request = start().finally(() => mutationFlight.delete(flightKey));
    mutationFlight.set(flightKey, request);
    return request as Promise<T>;
  }
  return start();
}

const mutationFlight = new Map<string, Promise<unknown>>();

async function replayQueuedMutations() {
  if (typeof window === "undefined" || navigator.onLine === false) return;
  const rows = readQueue(window.localStorage);
  if (!rows.length) return;
  writeQueue(window.localStorage, []);
  for (const row of rows) {
    try {
      await fetchJson(row.path, { method: row.method, body: row.body || undefined, headers: { "Idempotency-Key": row.key } });
    } catch {
      enqueue(window.localStorage, row);
    }
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    void replayQueuedMutations();
  });
}

function post<T>(path: string, body?: unknown, timeoutMs?: number) {
  invalidateCache(path);
  return fetchJson<T>(path, { method: "POST", body: body ? JSON.stringify(body) : undefined }, true, { timeoutMs });
}

function put<T>(path: string, body: unknown) {
  invalidateCache(path);
  return fetchJson<T>(path, { method: "PUT", body: JSON.stringify(body) });
}

function prefetch(path: string) {
  void fetchJson(path).catch(() => {});
}

export const paths = {
  categories: () => "/api/categories",
  overview: (filters: Filters = {}) =>
    `/api/dashboard/overview${qs({ period: filters.period, employee: filters.employee, category: filters.category })}`,
  activity: (filters: Filters = {}) =>
    `/api/dashboard/activity${qs({ period: filters.period, employee: filters.employee, category: filters.category })}`,
  pipeline: (filters: Filters = {}) =>
    `/api/dashboard/pipeline${qs({ employee: filters.employee, category: filters.category })}`,
  conversion: (filters: Filters = {}) =>
    `/api/dashboard/conversion${qs({ employee: filters.employee, category: filters.category })}`,
  summary: (filters: Filters = {}) =>
    `/api/reports/summary${qs({ period: filters.period, employee: filters.employee, category: filters.category })}`,
  leads: (filters: Filters = {}) =>
    `/api/leads${qs({ search: filters.search, employee: filters.employee, category: filters.category, stage: filters.stage })}`,
  sources: () => "/api/settings/sources",
  syncStatus: () => "/api/sync/status",
  targets: () => "/api/settings/targets",
  lead: (id: number) => `/api/leads/${id}`,
};

export const api = {
  peek<T>(path: string): T | null {
    const cached = responseCache.get(ownerKey("GET", path));
    if (canServe(cached, Date.now())) return cached?.data as T;
    return null;
  },
  getCached<T>(path: string): T | null {
    return api.peek<T>(path);
  },
  subscribe(listener: (prefix: string) => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  clearCache() {
    prefetchGeneration += 1;
    responseCache.clear();
    inflight.clear();
  },
  warmPortal(role: "admin" | "employee", leadsTeam = false) {
    const generation = prefetchGeneration;
    const paths = role === "admin"
      ? ["/api/admin/dashboard", "/api/hrm/tasks", "/api/hrm/attendance/summary", "/api/hrm/attendance", "/api/hrm/weekly-schedules?status=all&page=1&page_size=20", "/api/notifications?days=3", "/api/chat/conversations", "/api/admin/performance/scores", "/api/admin/evaluations/summary", "/api/hrm/reports", "/api/time/board"]
      : ["/api/employee/dashboard", "/api/employee/tasks", "/api/employee/attendance", "/api/employee/weekly-schedule", "/api/notifications?days=3", "/api/chat/conversations", "/api/employee/performance", "/api/time/board"];
    if (leadsTeam) paths.push("/api/time/board?team=true");
    paths.forEach((path, index) => {
      window.setTimeout(() => {
        if (generation !== prefetchGeneration) return;
        if (!getToken()) return;
        void fetchJson(path).catch(() => undefined);
      }, 400 + index * 220);
    });
  },
  paths,
  login: (email: string, password: string) =>
    fetchJson<{
      access_token: string;
      role: string;
      employee_id: number | null;
      name: string | null;
      email: string;
      sales_access?: boolean;
      can_review_tasks?: boolean;
      leads_team?: boolean;
      presence_acknowledged?: boolean;
    }>(
      "/api/auth/login",
      { method: "POST", body: JSON.stringify({ email, password }) },
      false,
      { idempotent: true }
    ),
  changePassword: async (current_password: string, new_password: string) => {
    const result = await post<{ status: string; access_token: string }>("/api/auth/change-password", {
      current_password,
      new_password,
    });
    const auth = getStoredAuth();
    if (auth && result.access_token) storeAuth({ ...auth, token: result.access_token });
    return result;
  },
  me: () =>
    fetchJson<{
      id: number;
      email: string;
      role: string;
      employee_id: number | null;
      name: string | null;
      is_active: boolean;
      sales_access?: boolean;
      can_review_tasks?: boolean;
      leads_team?: boolean;
      presence_acknowledged?: boolean;
    }>("/api/auth/me"),

  adminDashboard: () => fetchJson<any>("/api/admin/dashboard"),
  adminEmployees: () => fetchJson<any[]>("/api/admin/employees"),
  createEmployee: (data: Record<string, unknown>) => post<any>("/api/admin/employees", data, 60_000),
  updateEmployee: (id: number, data: Record<string, unknown>) => put<any>(`/api/admin/employees/${id}`, data),
  deleteEmployee: (id: number) => {
    invalidateCache("/api/admin/employees");
    invalidateCache("/api/employees");
    invalidateCache("/api/hrm/tasks");
    invalidateCache("/api/leads");
    return fetchJson<{ status: string }>(`/api/admin/employees/${id}`, { method: "DELETE" });
  },
  adminDepartments: () => fetchJson<any[]>("/api/admin/departments"),
  createDepartment: (data: { name: string; description?: string }) => post<any>("/api/admin/departments", data),
  updateDepartment: (id: number, data: { name?: string; description?: string }) => put<any>(`/api/admin/departments/${id}`, data),
  deleteDepartment: (id: number) => {
    invalidateCache("/api/admin/departments");
    return fetchJson<any>(`/api/admin/departments/${id}`, { method: "DELETE" });
  },
  adminSettings: () => fetchJson<Record<string, string>>("/api/admin/settings"),
  updateSettings: (settings: Record<string, string>) => put<Record<string, string>>("/api/admin/settings", { settings }),
  auditLogs: () => fetchJson<any[]>("/api/admin/audit-logs"),
  adminAnnouncements: () => fetchJson<any[]>("/api/admin/announcements"),
  createAnnouncement: (data: { title: string; body: string }) => post<any>("/api/admin/announcements", data),
  createEvaluation: (data: Record<string, unknown>) => post<any>("/api/admin/evaluations", data),
  listEvaluations: () => fetchJson<any[]>("/api/admin/evaluations"),
  performanceScores: (params: Record<string, string | undefined> = {}) => fetchJson<any[]>(`/api/admin/performance/scores${qs(params)}`),
  calculatePerformance: (employeeId: number) => post<any>(`/api/admin/performance/${employeeId}/calculate`),
  calculatePerformancePeriod: (data: { period_start: string; period_end: string; employee_ids?: number[] }) =>
    post<{ scores: any[] }>("/api/admin/performance/calculate", data),

  attendanceEvaluation: (params: Record<string, string | undefined>) => fetchJson<any>(`/api/attendance/evaluation${qs(params)}`),
  attendanceEvaluationCsv: (params: Record<string, string | undefined>) => `/api/attendance/evaluation.csv${qs(params)}`,
  projects: (missing = false) => fetchJson<any[]>(`/api/projects${missing ? "?missing_due=true" : ""}`),
  createProject: (data: Record<string, unknown>) => post<any>("/api/projects", data),
  updateProject: (id: number, data: Record<string, unknown>) => put<any>(`/api/projects/${id}`, data),
  setProjectDueDates: (items: { id: number; due_at: string }[]) => post<any>("/api/projects/due-dates", { items }),
  testProjectEmail: () => post<{ status: string }>("/api/projects/reminders/test-email", {}),
  hrmAttendance: () => fetchJson<any>("/api/hrm/attendance/summary"),
  hrmAttendanceList: (params: Record<string, string> = {}) =>
    fetchJson<any[]>(`/api/hrm/attendance${qs(params)}`),
  correctAttendance: (id: number, data: Record<string, unknown>) => put<any>(`/api/hrm/attendance/${id}/correct`, data),
  hrmExceptions: (status?: string) => fetchJson<any[]>(`/api/hrm/exceptions${status ? `?status=${status}` : ""}`),
  resolveException: (id: number, data: { status: string; admin_response?: string }) =>
    post<any>(`/api/hrm/exceptions/${id}/resolve`, data),
  hrmTasks: () => fetchJson<any[]>("/api/hrm/tasks"),
  createTask: (data: Record<string, unknown>) => post<any>("/api/hrm/tasks", data),
  approveTask: (id: number) => post<any>(`/api/hrm/tasks/${id}/approve`),
  rejectTask: (id: number, reason?: string) => post<any>(`/api/hrm/tasks/${id}/reject`, { reason }),
  updateTask: (id: number, data: Record<string, unknown>) => put<any>(`/api/hrm/tasks/${id}`, data),
  hrmSchedules: (params: Record<string, string> = {}) => fetchJson<any[]>(`/api/hrm/schedules${qs(params)}`),
  lockSchedules: () => post<{ locked_count: number }>("/api/hrm/schedules/lock"),
  scheduleChanges: (status?: string) =>
    fetchJson<any[]>(`/api/hrm/schedule-changes${status ? `?status=${status}` : ""}`),
  reviewScheduleChange: (id: number, data: { status: string; admin_response?: string }) =>
    post<any>(`/api/hrm/schedule-changes/${id}/review`, data),
  hrmReports: () => fetchJson<any>("/api/hrm/reports"),
  runDailyJobs: () => post<any>("/api/hrm/jobs/daily"),

  employeeDashboard: () => fetchJson<any>("/api/employee/dashboard"),
  presenceEngage: (body: { visible: boolean; focused: boolean; interacted: boolean }) =>
    fetchJson<any>("/api/employee/presence/engage", { method: "POST", body: JSON.stringify(body) }),
  presenceNow: () => fetchJson<any>("/api/employee/presence"),
  presenceBreak: (action: "start" | "end") => post<any>(`/api/employee/presence/break/${action}`),
  acknowledgePresence: () => post<any>("/api/employee/presence/acknowledge"),
  attendanceCharts: (params: Record<string, string | undefined>) => fetchJson<any>(`/api/attendance/charts${qs(params)}`),
  scheduleBoard: (params: Record<string, string | undefined>) => fetchJson<any>(`/api/attendance/schedule-board${qs(params)}`),
  weekStats: (params: Record<string, string | undefined>) => fetchJson<any>(`/api/attendance/week-stats${qs(params)}`),
  weeklyReportPath: (params: Record<string, string | undefined>) => `/api/reports/weekly${qs(params)}`,
  weeklyReportZipPath: (params: Record<string, string | undefined>) => `/api/reports/weekly.zip${qs(params)}`,
  employeeProfile: () => fetchJson<any>("/api/employee/profile"),
  updateProfile: (data: Record<string, unknown>) => put<any>("/api/employee/profile", data),
  uploadProfilePhoto: async (file: File) => {
    invalidateCache("/api/employee/profile");
    invalidateCache("/api/employee/dashboard");
    const form = new FormData();
    form.append("file", file);
    const res = await fetch(`${API_URL}/api/employee/profile/photo`, {
      method: "POST",
      headers: authHeaders(),
      body: form,
    });
    if (res.status === 401) {
      onUnauthorized?.();
      throw new Error("Session expired. Please sign in again.");
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Upload failed");
    }
    return res.json() as Promise<{ profile_photo_url: string }>;
  },
  employeeTasks: () => fetchJson<any[]>("/api/employee/tasks"),
  taskDocuments: (taskId: number) => fetchJson<any[]>(`/api/team/tasks/${taskId}/documents`),
  deleteTaskDocument: (taskId: number, documentId: number) => {
    invalidateCache("/api/team");
    return fetchJson<any>(`/api/team/tasks/${taskId}/documents/${documentId}`, { method: "DELETE" });
  },
  uploadTaskFile: (taskId: number, file: File, kind: "instruction" | "submission", onProgress?: (value: number) => void, admin = false) =>
    new Promise<any>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const form = new FormData();
      let url = `${API_URL}/api/employee/tasks/${taskId}/documents`;
      if (kind === "instruction") {
        url = `${API_URL}/api/team/tasks/${taskId}/instructions`;
        form.append("files", file);
      } else if (admin) {
        url = `${API_URL}/api/hrm/tasks/${taskId}/documents`;
        form.append("file", file);
        form.append("kind", kind);
      } else {
        form.append("file", file);
      }
      xhr.open("POST", url);
      const token = getToken();
      if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) onProgress(Math.round((event.loaded / event.total) * 100));
      };
      xhr.onload = () => {
        if (xhr.status === 401) {
          onUnauthorized?.();
          reject(new Error("Session expired. Please sign in again."));
          return;
        }
        if (xhr.status < 200 || xhr.status >= 300) {
          let detail = "Upload failed";
          try {
            const body = JSON.parse(xhr.responseText);
            if (typeof body.detail === "string") detail = body.detail;
          } catch {
            detail = "Upload failed";
          }
          reject(new Error(detail));
          return;
        }
        resolve(JSON.parse(xhr.responseText || "{}"));
      };
      xhr.onerror = () => reject(new Error("Upload failed"));
      xhr.send(form);
    }),
  uploadTaskDocument: async (taskId: number, file: File) => {
    const form = new FormData();
    form.append("file", file);
    const res = await fetch(`${API_URL}/api/employee/tasks/${taskId}/documents`, {
      method: "POST",
      headers: authHeaders(),
      body: form,
    });
    if (res.status === 401) {
      onUnauthorized?.();
      throw new Error("Session expired. Please sign in again.");
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(typeof err.detail === "string" ? err.detail : "Upload failed");
    }
    return res.json();
  },
  reviewDocuments: () => fetchJson<any[]>("/api/employee/reviews/documents"),
  adminTaskDocuments: () => fetchJson<any[]>("/api/admin/task-documents"),
  adminErrors: () => fetchJson<any[]>("/api/admin/errors"),
  createEmployeeTask: (data: Record<string, unknown>) => post<any>("/api/employee/tasks", data),
  createEmployeeTaskWithDocuments: (fields: Record<string, string>, files: File[], onProgress?: (value: number) => void) =>
    new Promise<any>((resolve, reject) => {
      const body = new FormData();
      Object.entries(fields).forEach(([key, value]) => {
        if (value) body.append(key, value);
      });
      files.forEach((file) => body.append("files", file));
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${API_URL}/api/employee/tasks/with-documents`);
      xhr.timeout = 120000;
      const token = getToken();
      if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) onProgress(Math.round((event.loaded / event.total) * 100));
      };
      xhr.onload = () => {
        invalidateCache("/api/employee/tasks");
        invalidateCache("/api/hrm/tasks");
        if (xhr.status === 401) {
          onUnauthorized?.();
          reject(new Error("Session expired. Please sign in again."));
          return;
        }
        let detail = "The task and its documents were not saved";
        let parsed: any = {};
        try {
          parsed = JSON.parse(xhr.responseText || "{}");
          if (typeof parsed.detail === "string") detail = parsed.detail;
        } catch {
          parsed = {};
        }
        if (xhr.status < 200 || xhr.status >= 300) {
          reject(new Error(detail));
          return;
        }
        resolve(parsed);
      };
      xhr.onerror = () => reject(new Error("The task and its documents were not saved"));
      xhr.ontimeout = () => reject(new Error("The upload timed out. Try a smaller file."));
      xhr.send(body);
    }),
  updateEmployeeTask: (id: number, data: Record<string, unknown>) => put<any>(`/api/employee/tasks/${id}`, data),
  toggleChecklist: (taskId: number, itemId: number, completed: boolean) =>
    post<any>(`/api/employee/tasks/${taskId}/checklist/${itemId}/toggle?completed=${completed}`),
  startTimer: (taskId: number) => post<any>(`/api/employee/tasks/${taskId}/timer/start`),
  stopTimer: (logId: number) => post<any>(`/api/employee/tasks/timer/${logId}/stop`),
  employeeAttendance: () => fetchJson<any[]>("/api/employee/attendance"),
  timeBoard: (path: string) => fetchJson<any>(path),
  timeSummary: (employeeId: number, start: string, end: string) => fetchJson<any>(`/api/time/summary?employee_id=${employeeId}&start=${start}&end=${end}`),
  checkIn: () => post<any>("/api/employee/attendance/check-in"),
  checkOut: () => post<any>("/api/employee/attendance/check-out"),
  reviewLateCheckout: (id: number, data: { action: string; reason: string; minutes?: number }) =>
    put<any>(`/api/hrm/attendance/${id}/review`, data),
  weeklySchedule: (fresh = false) => fetchJson<any>("/api/employee/weekly-schedule", {}, true, { fresh }),
  submitWeeklySchedule: (data: Record<string, unknown>) => post<any>("/api/employee/weekly-schedule", data),
  withdrawWeeklySchedule: (id: number) => post<any>(`/api/employee/weekly-schedule/${id}/withdraw`),
  readWeeklySchedule: (employeeId: number) => fetchJson<any>(`/api/employee/weekly-schedule/read/${employeeId}`),
  weeklyList: (path: string, fresh = false) => fetchJson<any>(path, {}, true, { fresh }),
  weeklyQueue: () => fetchJson<any>("/api/hrm/weekly-schedules?status=pending&page_size=1"),
  notificationEmail: () => fetchJson<any>("/api/account/notification-email"),
  requestNotificationEmail: (email: string) => post<any>("/api/account/notification-email/request", { email }),
  confirmNotificationEmail: (code: string) => post<any>("/api/account/notification-email/confirm", { code }),
  saveNotificationPrefs: (categories: string[]) => put<any>("/api/account/notification-email/preferences", { categories }),
  testNotificationEmail: () => post<any>("/api/account/notification-email/test"),
  notificationEmailLog: () => fetchJson<any[]>("/api/account/notification-email/log"),
  missingSchedules: () => fetchJson<any>("/api/hrm/weekly-schedules/missing"),
  setEmployeeSchedule: (data: Record<string, unknown>) => post<any>("/api/hrm/weekly-schedules/admin-edit", data),
  remindSchedules: () => post<any>("/api/hrm/weekly-schedules/remind"),
  schedulePreview: () => fetchJson<any>("/api/hrm/weekly-schedules/default-preview"),
  createDefaultSchedules: () => post<any>("/api/hrm/weekly-schedules/default-create", { confirm: true }),
  approveWeeklySchedule: (id: number) => post<any>(`/api/hrm/weekly-schedules/${id}/approve`),
  rejectWeeklySchedule: (id: number, note: string) => post<any>(`/api/hrm/weekly-schedules/${id}/reject`, { note }),
  bulkApproveSchedules: (schedule_ids: number[]) => post<any>("/api/hrm/weekly-schedules/bulk-approve", { schedule_ids, confirm: true }),
  holidays: () => fetchJson<any[]>("/api/hrm/holidays"),
  saveHoliday: (data: { date: string; name: string }) => post<any>("/api/hrm/holidays", data),
  attendanceExportUrl: () => `${API_URL}/api/hrm/attendance/export.csv`,
  getSchedule: (week_start: string) => fetchJson<any[]>(`/api/employee/schedule?week_start=${week_start}`),
  submitSchedule: (data: Record<string, unknown>) => post<any>("/api/employee/schedule/submit", data),
  requestScheduleChange: (data: Record<string, unknown>) => post<any>("/api/employee/schedule/change-request", data),
  employeeExceptions: () => fetchJson<any[]>("/api/employee/exceptions"),
  explainException: (id: number, explanation: string) =>
    post<any>(`/api/employee/exceptions/${id}/explain`, { explanation }),
  notifications: () => fetchJson<any[]>("/api/notifications?days=3"),
  notificationUnreadCount: () => fetchJson<{ count: number }>("/api/notifications/unread-count?days=3"),
  markNotificationRead: (id: number) => post<any>(`/api/notifications/${id}/read`),
  markAllNotificationsRead: () => post<{ updated: number }>("/api/notifications/read-all", {}),
  pushPublicKey: () => fetchJson<{ public_key: string }>("/api/push/public-key"),
  pushInstallPolicy: () => fetchJson<{ require_home_screen: boolean }>("/api/push/install-policy", {}, false),
  pushSubscriptions: () => fetchJson<Array<{ id: number; device_label: string | null; platform: string | null; last_used_at: string | null; endpoint: string }>>("/api/push/subscriptions", {}, true, { fresh: true }),
  pushSubscribe: (data: { endpoint: string; keys: { p256dh: string; auth: string }; device_label?: string; platform?: string }) => post<{ status: string }>("/api/push/subscribe", data),
  pushUnsubscribe: (endpoint: string) => post<{ status: string }>("/api/push/unsubscribe", { endpoint }),
  pushTest: (endpoint: string) => post<{ status: string }>("/api/push/test", { endpoint }),
  markAllChatRead: () => post<{ updated: number }>("/api/chat/read-all", {}),
  teamSummary: () => fetchJson<any>("/api/team/me", {}, true, { fresh: true }),
  teamPerson: (employeeId: number) => fetchJson<any>(`/api/team/people/${employeeId}`, {}, true, { fresh: true }),
  teamTasks: (employeeId: number) => fetchJson<any[]>(`/api/team/reports/${employeeId}/tasks`, {}, true, { fresh: true }),
  assignTeamTask: (employeeId: number, data: Record<string, unknown>) =>
    post<any>(`/api/team/reports/${employeeId}/tasks`, { ...data, assigned_employee_id: employeeId }),
  assignTaskWithInstructions: (employeeId: number, fields: Record<string, string>, files: File[], onProgress?: (value: number) => void) =>
    new Promise<any>((resolve, reject) => {
      const body = new FormData();
      Object.entries(fields).forEach(([key, value]) => {
        if (value) body.append(key, value);
      });
      files.forEach((file) => body.append("files", file));
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${API_URL}/api/team/reports/${employeeId}/tasks/with-instructions`);
      xhr.timeout = 120000;
      const token = getToken();
      if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) onProgress(Math.round((event.loaded / event.total) * 100));
      };
      xhr.onload = () => {
        invalidateCache("/api/team");
        invalidateCache("/api/hrm/tasks");
        if (xhr.status === 401) {
          onUnauthorized?.();
          reject(new Error("Session expired. Please sign in again."));
          return;
        }
        let detail = "The task and its instruction files were not saved";
        let parsed: any = {};
        try {
          parsed = JSON.parse(xhr.responseText || "{}");
          if (typeof parsed.detail === "string") detail = parsed.detail;
        } catch {
          parsed = {};
        }
        if (xhr.status < 200 || xhr.status >= 300) {
          reject(new Error(detail));
          return;
        }
        resolve(parsed);
      };
      xhr.onerror = () => reject(new Error("The task and its instruction files were not saved"));
      xhr.ontimeout = () => reject(new Error("The upload took too long. Nothing was saved. Please try again."));
      void wakeApi().finally(() => xhr.send(body));
    }),
  uploadInstructions: async (taskId: number, files: File[]) => {
    const body = new FormData();
    files.forEach((file) => body.append("files", file));
    const response = await resilientFetch(`/api/team/tasks/${taskId}/instructions`, { method: "POST", body }, true, false);
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(typeof err.detail === "string" ? err.detail : "Those instruction files could not be saved");
    }
    return response.json();
  },
  removeInstruction: (taskId: number, documentId: number) =>
    fetchJson<any>(`/api/team/tasks/${taskId}/instructions/${documentId}`, { method: "DELETE" }),
  reviewTeamTask: (taskId: number, data: Record<string, unknown>) => post<any>(`/api/team/tasks/${taskId}/reviews`, data),
  reviewTeamMember: (employeeId: number, data: Record<string, unknown>) =>
    post<any>(`/api/team/reports/${employeeId}/evaluations`, data),
  teamAssignments: () => fetchJson<any[]>("/api/admin/team-assignments", {}, true, { fresh: true }),
  createTeamAssignment: (data: { team_lead_id: number; employee_id: number }) => post<any>("/api/admin/team-assignments", data),
  removeTeamAssignment: (teamLeadId: number, employeeId: number) =>
    fetchJson<{ status: string }>(
      `/api/admin/team-assignments?team_lead_id=${teamLeadId}&employee_id=${employeeId}`,
      { method: "DELETE" },
    ),
  oversightSummary: () => fetchJson<any>("/api/oversight/summary", {}, true, { fresh: true }),
  oversightTeams: (query: string) => fetchJson<any>(`/api/oversight/teams${query}`, {}, true, { fresh: true }),
  oversightTeam: (id: number) => fetchJson<any>(`/api/oversight/teams/${id}`, {}, true, { fresh: true }),
  oversightTeamTasks: (id: number, query: string) => fetchJson<any>(`/api/oversight/teams/${id}/tasks${query}`, {}, true, { fresh: true }),
  oversightTeamReviews: (id: number) => fetchJson<any>(`/api/oversight/teams/${id}/reviews`, {}, true, { fresh: true }),
  oversightTeamActivity: (id: number, query: string) => fetchJson<any>(`/api/oversight/teams/${id}/activity${query}`, {}, true, { fresh: true }),
  oversightEmployee: (id: number) => fetchJson<any>(`/api/oversight/employees/${id}`, {}, true, { fresh: true }),
  oversightHierarchy: () => fetchJson<any>("/api/oversight/hierarchy", {}, true, { fresh: true }),
  oversightActivity: (query: string) => fetchJson<any>(`/api/oversight/activity${query}`, {}, true, { fresh: true }),
  oversightTrends: (query: string) => fetchJson<any>(`/api/oversight/trends${query}`, {}, true, { fresh: true }),
  employeeNotifications: () => fetchJson<any[]>("/api/notifications?days=3"),
  employeePerformance: () => fetchJson<any>("/api/employee/performance"),

  chatUnreadCount: () => fetchJson<{ count: number }>("/api/chat/unread-count"),
  chatAnnouncements: () => fetchJson<any[]>("/api/chat/announcements"),
  chatConversations: () => fetchJson<any[]>("/api/chat/conversations"),
  chatUsers: () => fetchJson<any[]>("/api/chat/users"),
  startDirectChat: (data: { employee_id?: number; user_id?: number }) => post<{ id: number }>("/api/chat/conversations/direct", data),
  chatMessages: (conversationId: number) => fetchJson<any[]>(`/api/chat/conversations/${conversationId}/messages`),
  sendChatMessage: (conversationId: number, body: string, hasAttachment = false) =>
    post<any>(`/api/chat/conversations/${conversationId}/messages`, { body, has_attachment: hasAttachment }),
  editChatMessage: (messageId: number, body: string, version?: number) =>
    put<any>(`/api/chat/messages/${messageId}`, { body, version }),
  deleteChatMessage: (messageId: number) =>
    fetchJson<any>(`/api/chat/messages/${messageId}`, { method: "DELETE" }),
  uploadChatAttachment: (messageId: number, file: File, onProgress?: (percent: number) => void, signal?: AbortSignal) =>
    new Promise<any>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const body = new FormData();
      body.append("file", file);
      xhr.open("POST", `${API_URL}/api/chat/messages/${messageId}/attachments`);
      const token = getToken();
      if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) onProgress(Math.round((event.loaded / event.total) * 100));
      };
      xhr.onload = () => {
        const parsed = JSON.parse(xhr.responseText || "{}");
        if (xhr.status < 200 || xhr.status >= 300) {
          reject(new Error(typeof parsed.detail === "string" ? parsed.detail : "That file could not be sent"));
          return;
        }
        resolve(parsed);
      };
      xhr.onerror = () => reject(new Error("That file could not be sent"));
      xhr.onabort = () => reject(new Error("Upload cancelled"));
      if (signal) signal.addEventListener("abort", () => xhr.abort());
      void wakeApi().finally(() => xhr.send(body));
    }),
  removeChatAttachment: (attachmentId: number) => fetchJson<{ status: string }>(`/api/chat/attachments/${attachmentId}`, { method: "DELETE" }),
  viewEvaluation: (id: number) => post<any>(`/api/employee/evaluations/${id}/view`),
  evaluationSummary: () => fetchJson<any[]>("/api/admin/evaluations/summary"),
  employeeEvaluations: (employeeId: number) => fetchJson<any>(`/api/admin/evaluations/employee/${employeeId}`),
  updateEvaluation: (id: number, data: Record<string, unknown>) => put<any>(`/api/admin/evaluations/${id}`, data),
  updateOwnEvaluation: (id: number, data: Record<string, unknown>) => put<any>(`/api/team/evaluations/${id}`, data),
  compareEvaluations: (left: number, right: number) => fetchJson<any>(`/api/admin/evaluations/compare?left=${left}&right=${right}`),

  overview: (filters: Filters) => fetchJson<any>(paths.overview(filters)),
  activity: (filters: Filters) => fetchJson<{ series: any[] }>(paths.activity(filters)),
  pipeline: (filters: Filters) => fetchJson<any>(paths.pipeline(filters)),
  conversion: (filters: Filters) => fetchJson<any>(paths.conversion(filters)),
  employees: () => fetchJson<any[]>("/api/employees"),
  summary: (filters: Filters = {}) => fetchJson<any>(paths.summary(filters)),
  categories: () => fetchJson<{ categories: string[] }>(paths.categories()),
  leads: (filters: Filters, fresh = false) => fetchJson<any[]>(paths.leads(filters), {}, true, { fresh }),
  leadsCount: () => fetchJson<{ count: number }>("/api/leads/count", {}, true, { fresh: true }),
  lead: (id: number) => fetchJson<any>(paths.lead(id)),
  sources: () => fetchJson<any[]>(paths.sources()),
  previewSheet: (data: { spreadsheet_url: string; data_type: string; sheet_gid?: number }) =>
    post<any>("/api/settings/sources/preview", data),
  createSource: (data: Record<string, unknown>) => post<any>("/api/settings/sources", data),
  syncStatus: () => fetchJson<any>(paths.syncStatus()),
  syncNow: () => post<any>("/api/sync"),
  waitForSync: async (timeoutMs = 180000) => {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      const status = await fetchJson<any>(paths.syncStatus(), {}, true, { fresh: true });
      if (!["running", "started", "queued"].includes(status.status)) return status;
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    throw new Error("Sync is taking longer than expected. Check Sync Settings for status.");
  },
  targets: () => fetchJson<any[]>(paths.targets()),
  prefetchRoute(href: string) {
    const routes: Record<string, string[]> = {
      "/admin/dashboard": ["/api/admin/dashboard"],
      "/admin/employees": ["/api/admin/employees", "/api/admin/departments"],
      "/admin/departments": ["/api/admin/departments"],
      "/admin/attendance": ["/api/hrm/attendance/summary", "/api/hrm/attendance"],
      "/admin/schedules": ["/api/hrm/weekly-schedules?status=all&page=1&page_size=20", "/api/hrm/weekly-schedules/missing", "/api/hrm/holidays"],
      "/admin/tasks": ["/api/hrm/tasks", "/api/admin/employees"],
      "/admin/exceptions": ["/api/hrm/exceptions"],
      "/admin/reports": ["/api/hrm/reports", "/api/admin/performance/scores"],
      "/admin/evaluations": ["/api/admin/evaluations/summary", "/api/admin/employees"],
      "/admin/time": ["/api/time/board"],
      "/admin/announcements": ["/api/admin/announcements"],
      "/admin/settings": ["/api/admin/settings"],
      "/admin/audit": ["/api/admin/audit-logs"],
      "/admin/notifications": ["/api/notifications?days=3"],
      "/admin/chat": ["/api/chat/conversations", "/api/chat/users", "/api/chat/announcements"],
      "/employee/dashboard": ["/api/employee/dashboard"],
      "/employee/attendance": ["/api/employee/attendance"],
      "/employee/time": ["/api/time/board"],
      "/employee/schedule": ["/api/employee/weekly-schedule"],
      "/employee/tasks": ["/api/employee/tasks"],
      "/employee/performance": ["/api/employee/performance"],
      "/employee/exceptions": ["/api/employee/exceptions"],
      "/employee/notifications": ["/api/notifications?days=3"],
      "/employee/profile": ["/api/employee/profile"],
      "/employee/chat": ["/api/chat/conversations", "/api/chat/users", "/api/chat/announcements"],
    };
    const match = Object.entries(routes)
      .sort((a, b) => b[0].length - a[0].length)
      .find(([prefix]) => href === prefix || href.startsWith(`${prefix}/`));
    match?.[1].forEach(prefetch);
  },
};
