"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { api } from "@/lib/api";

export default function EmployeeProjectsPage() {
  const [projects, setProjects] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.projects().then(setProjects).catch((err) => setError(err.message));
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Employee" title="Projects" description="Due times are shown in Pakistan time." />
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {projects.length === 0 ? <p className="text-sm text-muted-foreground">No projects are assigned to you.</p> : null}
      <div className="grid gap-3">
        {projects.map((project) => (
          <article key={project.id} className="card p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-medium">{project.name}</h2>
                <p className="text-sm text-muted-foreground">{project.owner_name} · {project.due_label || "No due time"}</p>
                {project.description ? <p className="mt-2 text-sm">{project.description}</p> : null}
              </div>
              {project.overdue ? <span className="rounded-full bg-red-100 px-2 py-1 text-xs font-medium text-red-800">Overdue</span> : null}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
