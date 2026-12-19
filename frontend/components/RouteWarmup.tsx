"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

export const ADMIN_ROUTES = [
  "/admin/dashboard",
  "/admin/employees",
  "/admin/departments",
  "/admin/attendance",
  "/admin/time",
  "/admin/schedules",
  "/admin/schedule-review",
  "/admin/tasks",
  "/admin/projects",
  "/admin/oversight",
  "/admin/exceptions",
  "/admin/reports",
  "/admin/performance",
  "/admin/evaluations",
  "/admin/announcements",
  "/admin/settings",
  "/admin/audit",
  "/admin/errors",
  "/admin/notifications",
  "/admin/chat",
];

export const EMPLOYEE_ROUTES = [
  "/employee/dashboard",
  "/employee/attendance",
  "/employee/time",
  "/employee/schedule",
  "/employee/schedule-review",
  "/employee/tasks",
  "/employee/projects",
  "/employee/team",
  "/employee/oversight",
  "/employee/performance",
  "/employee/exceptions",
  "/employee/profile",
  "/employee/notifications",
  "/employee/chat",
];

const started = new Set<string>();

/** The dev server ignores router.prefetch, so a real request is what compiles a page before it is opened. */
export function compileRoute(route: string) {
  if (started.has(route)) return Promise.resolve();
  started.add(route);
  return fetch(route, { credentials: "same-origin" }).catch(() => undefined);
}

/** Compile sidebar pages one at a time. A new click stops the queue so it is not stuck behind every other page. */
export function RouteWarmup({ routes }: { routes: string[] }) {
  const pathname = usePathname();
  const warmed = useRef(new Set<string>());

  useEffect(() => {
    let cancelled = false;
    warmed.current.add(pathname);
    const pending = routes.filter((route) => !warmed.current.has(route));
    if (!pending.length) return;

    (async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 400));
      for (const route of pending) {
        if (cancelled || document.hidden) return;
        warmed.current.add(route);
        await compileRoute(route);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pathname, routes]);

  return null;
}
