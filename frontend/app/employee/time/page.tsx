"use client";

import { WorkTimeBoard } from "@/components/WorkTimeBoard";
import { useAuth } from "@/contexts/AuthContext";

export default function EmployeeTimePage() {
  const { user } = useAuth();
  return <WorkTimeBoard eyebrow="Employee" teamToggle={Boolean(user?.leads_team)} />;
}
