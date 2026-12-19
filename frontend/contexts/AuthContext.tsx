"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { AuthUser, clearAuth, getHomeRoute, getStoredAuth, getToken, storeAuth } from "@/lib/auth";
import { API_URL, api, setOnUnauthorized } from "@/lib/api";
import { clearViewMemory } from "@/lib/viewMemory.mjs";

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<string>;
  logout: () => void;
  patchUser: (partial: Partial<AuthUser>) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    const endpoint = window.localStorage.getItem("vectorise_push_endpoint");
    const token = getToken();
    if (endpoint && token) {
      fetch(`${API_URL}/api/push/unsubscribe`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint }),
        keepalive: true,
      }).catch(() => undefined);
    }
    window.localStorage.removeItem("vectorise_push_endpoint");
    api.clearCache();
    clearViewMemory();
    clearAuth();
    setUser(null);
    window.location.href = "/login";
  }, []);

  useEffect(() => {
    setOnUnauthorized(logout);
  }, [logout]);

  useEffect(() => {
    const stored = getStoredAuth();
    if (!stored?.token) {
      setLoading(false);
      return;
    }
    setUser(stored);
    setLoading(false);
    api.me()
      .then((me) => {
        const current = getStoredAuth();
        if (!current || current.token !== stored.token) return;
        const authUser: AuthUser = {
          email: me.email,
          role: me.role as AuthUser["role"],
          employee_id: me.employee_id,
          name: me.name,
          token: stored.token,
          sales_access: Boolean(me.sales_access),
          can_review_tasks: Boolean(me.can_review_tasks),
          leads_team: Boolean(me.leads_team),
          presence_acknowledged: Boolean(me.presence_acknowledged),
        };
        storeAuth(authUser);
        setUser(authUser);
        api.warmPortal(authUser.role, authUser.leads_team);
      })
      .catch((err: Error) => {
        if (err?.message === "Session expired. Please sign in again.") {
          clearAuth();
          setUser(null);
        }
      });
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const result = await api.login(email, password);
    api.clearCache();
    const authUser: AuthUser = {
      email: result.email,
      role: result.role as AuthUser["role"],
      employee_id: result.employee_id,
      name: result.name,
      token: result.access_token,
      sales_access: Boolean(result.sales_access),
      can_review_tasks: Boolean(result.can_review_tasks),
      leads_team: Boolean(result.leads_team),
      presence_acknowledged: Boolean(result.presence_acknowledged),
    };
    storeAuth(authUser);
    setUser(authUser);
    api.warmPortal(authUser.role, authUser.leads_team);
    return getHomeRoute(authUser.role);
  }, []);

  const patchUser = useCallback((partial: Partial<AuthUser>) => {
    setUser((current) => {
      if (!current) return current;
      const next = { ...current, ...partial };
      storeAuth(next);
      return next;
    });
  }, []);

  const value = useMemo(() => ({ user, loading, login, logout, patchUser }), [user, loading, login, logout, patchUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
