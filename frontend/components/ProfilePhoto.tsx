"use client";

import { useEffect, useState } from "react";
import { fetchAuthedMedia } from "@/lib/api";

const SIZES = {
  md: "h-12 w-12 text-lg",
  lg: "h-20 w-20 text-2xl",
};

export function ProfilePhoto({ url, name, size = "md" }: { url?: string | null; name?: string; size?: "md" | "lg" }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!url) {
      setSrc(null);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;
    fetchAuthedMedia(url).then((next) => {
      if (!active) {
        if (next) URL.revokeObjectURL(next);
        return;
      }
      objectUrl = next;
      setSrc(next);
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url]);

  const box = SIZES[size];
  if (src) {
    return <img src={src} alt={name ? `${name} profile photo` : "Profile photo"} className={`${box} shrink-0 rounded-full object-cover object-center`} />;
  }
  return (
    <div className={`${box} flex shrink-0 items-center justify-center rounded-full bg-ink/10 font-display`} aria-hidden="true">
      {name?.[0] || "?"}
    </div>
  );
}
