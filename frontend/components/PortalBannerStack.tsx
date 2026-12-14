"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { bannerCopy } from "@/components/PushSurfaces";
import { usePush } from "@/components/PushExperience";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";

type Gap = "both" | "email" | "phone";

export function PortalBannerStack({ profile = false, tracking = false }: { profile?: boolean; tracking?: boolean }) {
  const pathname = usePathname();
  const push = usePush();
  const { user, patchUser } = useAuth();
  const [gap, setGap] = useState<Gap | null>(null);
  const [ackHidden, setAckHidden] = useState(false);
  const [ackBusy, setAckBusy] = useState(false);
  const [ackError, setAckError] = useState<string | null>(null);
  const [learnMore, setLearnMore] = useState(false);
  const showAck = tracking && user?.presence_acknowledged === false && !ackHidden;
  const [needsEmail, setNeedsEmail] = useState(false);
  const [emailDialog, setEmailDialog] = useState(false);

  useEffect(() => {
    if (!profile) return;
    let active = true;
    async function load() {
      try {
        const row = await api.employeeProfile();
        if (!active) return;
        const email = String(row.notification_email || "").trim();
        const phone = String(row.phone || "").trim();
        if (!email && !phone) setGap("both");
        else if (!email) setGap("email");
        else if (!phone) setGap("phone");
        else setGap(null);
      } catch {
        if (active) setGap(null);
      }
    }
    load();
    window.addEventListener("profile-contact-saved", load);
    return () => {
      active = false;
      window.removeEventListener("profile-contact-saved", load);
    };
  }, [profile, pathname]);

  useEffect(() => {
    let active = true;
    api.notificationEmail()
      .then((row) => {
        if (!active) return;
        const missing = user?.role === "admin" && !row?.verified;
        setNeedsEmail(missing);
        if (missing && user?.role === "admin" && !sessionStorage.getItem("portal-email-prompt")) {
          sessionStorage.setItem("portal-email-prompt", "1");
          setEmailDialog(true);
        }
      })
      .catch(() => undefined);
    const refresh = () => {
      api.notificationEmail().then((row) => setNeedsEmail(user?.role === "admin" && !row?.verified)).catch(() => undefined);
    };
    window.addEventListener("notification-email-changed", refresh);
    return () => {
      active = false;
      window.removeEventListener("notification-email-changed", refresh);
    };
  }, [user?.role, pathname]);

  const profileText =
    gap === "email"
      ? "Add your email in settings. Portal notifications are sent to the email you save."
      : gap === "phone"
        ? "Add your phone number in settings to complete your profile."
        : "Complete your profile. Add your email and phone number in settings.";
  const settingsPath = user?.role === "admin" ? "/admin/settings#notification-email" : "/employee/profile#notification-email";
  const showProfile = Boolean(profile && gap && !pathname.startsWith("/employee/profile"));
  const showEmail = !showProfile && needsEmail && !pathname.includes("settings") && !pathname.startsWith("/employee/profile");
  const showPush = !showProfile && !showEmail && Boolean(push.bannerOpen && push.state && push.facts);
  const showTracking = !showProfile && !showEmail && !showPush && showAck;
  const open = showProfile || showEmail || showPush || showTracking;

  function acknowledge() {
    if (ackBusy) return;
    setAckBusy(true);
    setAckError(null);
    setAckHidden(true);
    api.acknowledgePresence()
      .then(() => patchUser({ presence_acknowledged: true }))
      .catch(() => {
        setAckError("Saved on this device for now. It will be checked again next time you open the portal.");
        window.setTimeout(() => {
          api.acknowledgePresence().then(() => patchUser({ presence_acknowledged: true })).catch(() => undefined);
        }, 4000);
      })
      .finally(() => setAckBusy(false));
  }

  return (
    <div className={`grid transition-[grid-template-rows] duration-300 ease-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
      <div className="overflow-hidden">
        <div className="px-4 pb-1 pt-3 sm:px-5 md:px-10 lg:px-12">
          {showEmail && !emailDialog ? (
            <div className="flex min-h-14 flex-col items-stretch justify-between gap-3 rounded-2xl border border-[#0f1c2e]/10 bg-white px-4 py-3 sm:flex-row sm:items-center" role="region" aria-label="Notification email">
              <p className="min-w-0 flex-1 text-sm leading-5 text-[#0f1c2e]">Add a verified notification email so portal updates can reach you. You can keep using the portal.</p>
              <a href={settingsPath} className="btn-primary shrink-0 text-center text-sm">Add email</a>
            </div>
          ) : null}
          {showTracking ? (
            <div className="flex min-h-14 flex-col items-stretch justify-between gap-3 rounded-2xl border border-[#0f1c2e]/10 bg-white px-4 py-3 sm:flex-row sm:items-center" role="region" aria-label="Activity tracking">
              <div className="min-w-0 flex-1">
                <p className="text-sm leading-5 text-[#0f1c2e]">We track your activity in this portal during work hours.</p>
                {learnMore ? <p className="mt-1 text-xs text-muted-foreground">While you are checked in, the portal records whether you are active, idle, or away. On Chrome and Edge it can use system activity detection. It does not read what you type, and it does not take screenshots. Keep this tab open while you are checked in.</p> : null}
                {ackError ? <p className="mt-1 text-xs text-muted-foreground">{ackError}</p> : null}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button type="button" className="inline-flex h-11 items-center px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground" onClick={() => setLearnMore((openMore) => !openMore)} aria-expanded={learnMore}>Learn more</button>
                <button type="button" className="btn-primary" onClick={acknowledge} disabled={ackBusy}>{ackBusy ? "Saving…" : "I understand"}</button>
              </div>
            </div>
          ) : null}
          {showProfile ? (
            <div className="flex min-h-14 flex-col items-stretch justify-between gap-3 rounded-2xl border border-[#0f1c2e]/10 bg-white px-4 py-3 sm:flex-row sm:items-center" role="region" aria-label="Complete profile">
              <p className="min-w-0 flex-1 text-sm leading-5 text-[#0f1c2e]">{profileText}</p>
              <a href="/employee/profile" className="btn-primary shrink-0 text-center text-sm">Complete profile</a>
            </div>
          ) : null}
          {showEmail && emailDialog ? (
            <div className="mt-3 flex min-h-14 flex-col gap-3 rounded-2xl border border-[#0f1c2e]/10 bg-white px-4 py-3" role="dialog" aria-label="Add a notification email">
              <p className="text-sm text-[#0f1c2e]">Add a notification email in settings. This stays until the address is verified and does not block the portal.</p>
              <div className="flex gap-2">
                <a href={settingsPath} className="btn-primary text-sm">Open settings</a>
                <button type="button" className="btn-secondary" onClick={() => setEmailDialog(false)}>Not now</button>
              </div>
            </div>
          ) : null}
          {showPush && push.state && push.facts ? (
            <div className="flex min-h-14 flex-col items-stretch justify-between gap-3 rounded-2xl border border-[#0f1c2e]/10 bg-white px-4 py-3 sm:flex-row sm:items-center" role="region" aria-label="Notifications">
              <p className="min-w-0 flex-1 text-sm leading-5 text-[#0f1c2e]">{bannerCopy(push.state, push.facts)}</p>
              <div className="flex shrink-0 flex-wrap gap-2">
                {push.state === "CAN_ENABLE" ? <button type="button" className="btn-primary" onClick={push.enable}>Enable</button> : null}
                {push.state === "DENIED" ? <button type="button" className="btn-secondary" onClick={push.refresh}>I&apos;ve turned it on</button> : null}
                {push.state === "NEEDS_INSTALL_IOS" ? <button type="button" className="btn-primary" onClick={push.showGuide}>Show the steps</button> : null}
                {push.state === "IN_APP_BROWSER" ? <button type="button" className="btn-primary" onClick={push.copyLink}>Copy link</button> : null}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
