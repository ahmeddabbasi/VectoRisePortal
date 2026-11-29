"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BrandMark } from "@/components/BrandMark";
import { PushSurfaces } from "@/components/PushSurfaces";
import { useAuth } from "@/contexts/AuthContext";
import { wakeApi } from "@/lib/api";
import { safeReturnPath } from "@/lib/platform.mjs";

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [slow, setSlow] = useState(false);
  const [welcome, setWelcome] = useState(false);
  const nextPath = useRef<string | null>(null);

  useEffect(() => {
    wakeApi().catch(() => undefined);
    const standalone = window.matchMedia("(display-mode: standalone)").matches || Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
    setWelcome(standalone);
    nextPath.current = safeReturnPath(new URLSearchParams(window.location.search).get("next"));
  }, []);

  useEffect(() => {
    if (!loading) {
      setSlow(false);
      return;
    }
    const timer = window.setTimeout(() => setSlow(true), 3000);
    return () => window.clearTimeout(timer);
  }, [loading]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const route = await login(email, password);
      router.replace(nextPath.current || route);
    } catch (err: any) {
      const message = err?.message || "";
      setError(message && !message.includes("complete that just now") ? message : "We couldn't sign you in right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen">
      <PushSurfaces />
      <div className="flex min-h-screen items-center justify-center px-4">
      <div className="card w-full max-w-md p-8">
        <BrandMark />
        <h1 className="page-title mt-8">Workforce Portal</h1>
        <p className="page-description mt-2">{welcome ? "You're in the app now. Sign in to turn on notifications." : "Sign in to access your workspace"}</p>
        <form onSubmit={onSubmit} className="mt-8 space-y-4">
          <div>
            <label className="kpi-label" htmlFor="login-email">Email</label>
            <input id="login-email" className="input mt-2 w-full" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div>
            <label className="kpi-label" htmlFor="login-password">Password</label>
            <input id="login-password" className="input mt-2 w-full" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          {slow && !error ? (
            <div className="space-y-2" aria-live="polite">
              <p className="text-sm text-muted-foreground">Getting things ready, this will only take a moment.</p>
              <div className="h-1 overflow-hidden rounded-full bg-ink/10"><div className="h-full w-1/2 animate-pulse rounded-full bg-brand" /></div>
            </div>
          ) : null}
          {error ? (
            <div className="space-y-3" role="alert">
              <p className="text-sm text-red-600">{error}</p>
              {error.startsWith("We couldn't sign you in") ? <button type="button" className="btn-secondary" onClick={() => { setError(null); }}>Retry</button> : null}
            </div>
          ) : null}
          <button type="submit" className="btn-primary w-full" disabled={loading}>
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </div>
      </div>
    </div>
  );
}
