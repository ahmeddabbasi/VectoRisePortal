"use client";

import { useEffect, useState } from "react";
import { NotificationEmail } from "@/components/NotificationEmail";
import { PageHeader } from "@/components/PageHeader";
import { PushPrompt } from "@/components/PushPrompt";
import { api } from "@/lib/api";

const SETTING_LABELS: Record<string, string> = {
  check_in_grace_minutes: "Check-in grace period (minutes)",
  check_out_grace_minutes: "Check-out grace period (minutes)",
  schedule_deadline_day: "Schedule deadline day (0=Mon, 4=Fri)",
  daily_required_hours: "Daily required hours",
  daily_max_hours: "Daily maximum hours",
  weekly_required_hours: "Weekly required hours",
  weight_attendance: "Attendance weight %",
  weight_task_completion: "Task completion weight %",
  weight_deadline: "Deadline adherence weight %",
  weight_schedule: "Schedule adherence weight %",
  weight_evaluation: "HR evaluation weight %",
  missed_schedule_penalty: "Missed schedule penalty points",
  default_start_time: "Default start time",
  default_end_time: "Default end time",
  oversight_inactive_days: "Days without activity before a team is inactive",
  oversight_task_overdue_days: "Days past a due date before an alert",
  oversight_review_pending_days: "Days a completed task can wait for review",
  oversight_review_period_days: "Days between performance reviews",
  schedule_gate_enabled: "Require an approved schedule before check-in (true or false)",
  schedule_carry_over: "Carry over the last approved week (true or false)",
  early_check_in_minutes: "Minutes before the shift that check-in opens",
  min_shift_hours: "Shortest scheduled shift (hours)",
  max_shift_hours: "Longest scheduled shift (hours)",
  weekly_submit_deadline_weekday: "Schedule due weekday (0=Mon, 6=Sun)",
  weekly_submit_deadline_time: "Schedule due time (PKT)",
  schedule_reminder_friday: "Friday reminder time (PKT)",
  schedule_reminder_sunday: "Sunday reminder time (PKT)",
  off_day_check_in: "Off-day check-in (allow_and_flag or block)",
  open_checkin_policy: "Open check-in at day end",
  eod_cutoff_time: "End-of-day job time (PKT)",
  ios_require_home_screen: "Require the iPhone Home Screen app before the portal can be used (true or false). Leave false.",
  project_reminder_offsets: "Project reminder offsets, in minutes before the due time",
  project_overdue_daily: "Daily reminder after a project is overdue (true or false)",
  project_overdue_cap: "Maximum daily overdue reminders for one due date",
  project_remind_owner: "Remind the project owner (true or false)",
  project_remind_members: "Remind assigned project members (true or false)",
  project_remind_lead: "Remind the team lead (true or false)",
  document_max_mb: "Maximum task document size in MB",
  document_max_per_kind: "Maximum files of each kind on one task",
  chat_file_max_mb: "Maximum chat attachment size in MB",
  chat_files_per_message: "Maximum files on one chat message",
  chat_uploads_per_minute: "Chat uploads allowed per person each minute",
  chat_edit_window_minutes: "Minutes a person can edit or delete their own chat message",
  engagement_window_minutes: "Minutes between portal visits before idle starts",
  engagement_reminder_minutes: "Minutes without a visit before the reminder",
  engagement_confirm_seconds: "Seconds a return must last before idle ends",
  engagement_ping_seconds: "Minimum seconds between engagement pings",
  engagement_tracking_enabled: "Idle tracking when the portal is not visited (true or false)",
  manual_break_minutes: "Manual break allowance per day, in minutes",
  long_shift_review_hours: "Hours after which a shift is flagged for review",
};

export default function AdminWorkforceSettingsPage() {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    api.adminSettings().then(setSettings);
  }, []);

  async function save() {
    setMessage(null);
    try {
      const hidden = new Set(["daily_jobs_last_pkt_date"]);
      const visible = Object.fromEntries(Object.entries(settings).filter(([key]) => !hidden.has(key)));
      const updated = await api.updateSettings(visible);
      setSettings(updated);
      setMessage("Settings saved.");
    } catch (e: any) {
      setMessage(e.message);
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Admin" title="Workforce Settings" description="Configure grace periods, working hours, penalties, and performance weights." />
      <PushPrompt settings />
      <NotificationEmail admin />
      {message ? <p className="text-sm text-brand">{message}</p> : null}
      <div className="card space-y-4 p-6">
        {Object.entries(settings).filter(([key]) => key !== "daily_jobs_last_pkt_date").map(([key, value]) => (
          <div key={key} className="grid gap-2 md:grid-cols-2 md:items-center">
            <label className="text-sm font-medium">{SETTING_LABELS[key] || key}</label>
            <input className="input" value={value} onChange={(e) => setSettings({ ...settings, [key]: e.target.value })} />
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary" onClick={save}>Save Settings</button>
          <button type="button" className="btn-secondary" onClick={async () => {
            setMessage(null);
            try {
              const result = await api.testProjectEmail();
              setMessage(result.status === "ok" ? "Test email sent." : `Test email ${result.status}.`);
            } catch (err: any) {
              setMessage(err.message);
            }
          }}>Send test email</button>
        </div>
      </div>
    </div>
  );
}
