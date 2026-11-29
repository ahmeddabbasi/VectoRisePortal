"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { bannerCopy } from "@/components/PushSurfaces";
import { usePush } from "@/components/PushExperience";
import { api } from "@/lib/api";

type Gap = "both" | "email" | "phone";

export function PortalBannerStack({ profile = false }: { profile?: boolean }) {
  const pathname = usePathname();
  const push = usePush();
  const [gap, setGap] = useState<Gap | null>(null);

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

  const profileText =
    gap === "email"
      ? "Add your email in settings. Portal notifications are sent to the email you save."
      : gap === "phone"
        ? "Add your phone number in settings to complete your profile."
        : "Complete your profile. Add your email and phone number in settings.";
  const showProfile = Boolean(profile && gap && !pathname.startsWith("/employee/profile"));
  const showPush = !showProfile && Boolean(push.bannerOpen && push.state && push.facts);
  const open = showProfile || showPush;

  return (
    <div className={`grid transition-[grid-template-rows] duration-300 ease-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
      <div className="overflow-hidden">
        <div className="px-4 pb-1 pt-3 sm:px-5 md:px-10 lg:px-12">
          {showProfile ? (
            <div className="flex min-h-14 flex-col items-stretch justify-between gap-3 rounded-2xl border border-[#0f1c2e]/10 bg-white px-4 py-3 sm:flex-row sm:items-center" role="region" aria-label="Complete profile">
              <p className="min-w-0 flex-1 text-sm leading-5 text-[#0f1c2e]">{profileText}</p>
              <a href="/employee/profile" className="btn-primary shrink-0 text-center text-sm">Complete profile</a>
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
