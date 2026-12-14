"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const CATEGORIES = ["tasks", "schedules", "attendance", "reviews", "reports", "system"] as const;

export function NotificationEmail({ admin = false }: { admin?: boolean }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [view, setView] = useState<any>(null);
  const [log, setLog] = useState<any[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  async function load() {
    const row = await api.notificationEmail();
    setView(row);
    setEmail(row.email || "");
    if (admin) setLog(await api.notificationEmailLog().catch(() => []));
    window.dispatchEvent(new Event("notification-email-changed"));
  }

  useEffect(() => {
    load().catch(() => undefined);
  }, [admin]);

  async function saveCategories(next: string[]) {
    const row = await api.saveNotificationPrefs(next);
    setView(row);
  }

  return (
    <section id="notification-email" className="card space-y-3 p-6">
      <h2 className="font-display text-lg">Notification email</h2>
      <p className="text-sm text-muted-foreground">
        {view?.verified ? `Verified ${view.email}` : "Add an email and confirm it. Portal mail is sent only to a verified address."}
      </p>
      <div className="flex flex-wrap gap-2">
        <input className="input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@company.com" />
        <button type="button" className="btn-secondary" onClick={async () => { await api.requestNotificationEmail(email); setMessage("A confirmation code was sent."); }}>Send code</button>
      </div>
      <div className="flex flex-wrap gap-2">
        <input className="input" value={code} onChange={(event) => setCode(event.target.value)} placeholder="6-digit code" inputMode="numeric" />
        <button type="button" className="btn-primary" onClick={async () => { await api.confirmNotificationEmail(code); setMessage("Email verified."); await load(); }}>Confirm</button>
        <button type="button" className="btn-secondary" onClick={async () => { const result = await api.testNotificationEmail(); setMessage(result.status === "sent" ? "Test email sent." : "The test email was not accepted."); }}>Send test email</button>
      </div>
      <div className="flex flex-wrap gap-3 text-sm">
        {CATEGORIES.map((category) => {
          const selected = (view?.categories || []).includes(category);
          return (
            <label key={category} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={selected}
                onChange={() => {
                  const current = new Set<string>(view?.categories || []);
                  if (selected) current.delete(category);
                  else current.add(category);
                  void saveCategories(Array.from(current));
                }}
              />
              {category}
            </label>
          );
        })}
      </div>
      {message ? <p className="text-sm">{message}</p> : null}
      {admin && log.length ? (
        <ul className="space-y-1 text-sm">
          {log.slice(0, 8).map((row) => (
            <li key={row.id}>{row.status} · {row.subject} · {row.recipient}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
