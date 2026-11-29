"use client";

import { useAuth } from "@/contexts/AuthContext";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function EmployeeOversightLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const decided = typeof user?.leads_team === "boolean";
  const allowed = decided && user?.leads_team === true;

  useEffect(() => {
    if (!loading && decided && user && !user.leads_team) router.replace("/employee/dashboard");
  }, [decided, loading, router, user]);

  if (!allowed) return null;
  return children;
}
