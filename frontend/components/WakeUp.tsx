"use client";

import { useEffect } from "react";
import { wakeApi } from "@/lib/api";

export function WakeUp() {
  useEffect(() => {
    wakeApi().catch(() => undefined);
  }, []);
  return null;
}
