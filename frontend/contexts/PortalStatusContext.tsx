"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getStoredAuth, getToken } from "@/lib/auth";
import { api } from "@/lib/api";

type PortalStatus = {
  notificationUnread: number;
  chatUnread: number;
  schedulePending: number;
  setNotificationUnread: (count: number) => void;
  setChatUnread: (count: number) => void;
  setSchedulePending: (count: number) => void;
  refresh: () => void;
};

const PortalStatusContext = createContext<PortalStatus>({
  notificationUnread: 0,
  chatUnread: 0,
  schedulePending: 0,
  setNotificationUnread: () => undefined,
  setChatUnread: () => undefined,
  setSchedulePending: () => undefined,
  refresh: () => undefined,
});

export function usePortalStatus() {
  return useContext(PortalStatusContext);
}

/** Single shared poll for notification + chat badges (avoids duplicate requests on every navigation). */
export function PortalStatusProvider({ children }: { children: React.ReactNode }) {
  const [notificationUnread, setNotificationUnread] = useState(0);
  const [chatUnread, setChatUnread] = useState(0);
  const [schedulePending, setSchedulePending] = useState(0);

  const refresh = useCallback(() => {
    if (!getToken()) {
      setNotificationUnread(0);
      setChatUnread(0);
      setSchedulePending(0);
      return;
    }
    const jobs: Promise<unknown>[] = [
      api.notificationUnreadCount().catch(() => ({ count: 0 })),
      api.chatUnreadCount().catch(() => ({ count: 0 })),
    ];
    if (getStoredAuth()?.role === "admin") jobs.push(api.weeklyQueue().catch(() => ({ pending_count: 0 })));
    Promise.all(jobs).then((results) => {
      const notifications = results[0] as { count: number };
      const chat = results[1] as { count: number };
      setNotificationUnread(notifications.count);
      setChatUnread(chat.count);
      if (results[2]) setSchedulePending((results[2] as { pending_count?: number }).pending_count || 0);
    });
  }, []);

  useEffect(() => {
    refresh();
    const interval = window.setInterval(() => {
      if (!document.hidden) refresh();
    }, 15000);
    const onVisible = () => {
      if (!document.hidden) refresh();
    };
    const unsub = api.subscribe((prefix) => {
      if (prefix.includes("weekly-schedules") || prefix.includes("notifications") || prefix.includes("/api/chat")) refresh();
    });
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      unsub();
    };
  }, [refresh]);

  const value = useMemo(
    () => ({ notificationUnread, chatUnread, schedulePending, setNotificationUnread, setChatUnread, setSchedulePending, refresh }),
    [notificationUnread, chatUnread, schedulePending, refresh],
  );
  return <PortalStatusContext.Provider value={value}>{children}</PortalStatusContext.Provider>;
}
