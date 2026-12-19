"use client";

import dynamic from "next/dynamic";

export const AttendanceCharts = dynamic(
  () => import("@/components/AttendanceCharts").then((mod) => mod.AttendanceCharts),
  {
    ssr: false,
    loading: () => <div className="card h-64" aria-hidden />,
  },
);
