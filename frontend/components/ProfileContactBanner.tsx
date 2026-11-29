"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type Gap = "both" | "email" | "phone";

export function ProfileContactBanner() {
  const pathname = usePathname();
  const [gap, setGap] = useState<Gap | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const profile = await api.employeeProfile();
        if (!active) return;
        const email = String(profile.notification_email || "").trim();
        const phone = String(profile.phone || "").trim();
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
    window.addEventListener("focus", load);
    return () => {
      active = false;
      window.removeEventListener("profile-contact-saved", load);
      window.removeEventListener("focus", load);
    };
  }, [pathname]);

  if (!gap || pathname.startsWith("/employee/profile")) return null;

  const message =
    gap === "email"
      ? "Add your email in settings. Portal notifications are sent to the email you save."
      : gap === "phone"
        ? "Add your phone number in settings to complete your profile."
        : "Complete your profile. Add your email and phone number in settings. Portal notifications are sent to the email you save.";

  return (
    <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-[#0f1c2e]/12 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-[#0f1c2e]">{message}</p>
      <Link href="/employee/profile" className="btn-primary shrink-0 text-center text-sm">
        Complete profile
      </Link>
    </div>
  );
}
