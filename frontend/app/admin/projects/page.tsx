"use client";

import { useEffect, useState, type FormEvent } from "react";
import { PageHeader } from "@/components/PageHeader";
import { api } from "@/lib/api";

export default function AdminProjectsPage() {
  const [projects, setProjects] = useState<any[]>([]);
  const [missing, setMissing] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", owner_employee_id: 0, due_at: "", description: "" });
  const [memberIds, setMemberIds] = useState<number[]>([]);
  const [dueDrafts, setDueDrafts] = useState<Record<number, string>>({});

  async function load() {
    const [rows, gaps, people] = await Promise.all([
      api.projects(),
      api.projects(true),
      api.adminEmployees(),
    ]);
    setProjects(rows);
    setMissing(gaps);
    setEmployees(people);
    if (people[0]) setForm((current) => ({ ...current, owner_employee_id: current.owner_employee_id || people[0].id }));
  }

  useEffect(() => {
    load().catch((err) => setNotice(err.message));
  }, []);

  async function createProject(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    try {
      await api.createProject({ ...form, member_ids: memberIds });
      setForm((current) => ({ ...current, name: "", description: "", due_at: "" }));
      setMemberIds([]);
      setNotice("Project saved.");
      await load();
    } catch (err: any) {
      setNotice(err.message);
    }
  }

  async function saveDue(id: number) {
    if (!dueDrafts[id]) return;
    await api.updateProject(id, { due_at: dueDrafts[id] });
    await load();
  }

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Admin" title="Projects" description="Due times are Pakistan time. A project without a due time is listed until you set one." />
      {notice ? <p className="text-sm text-muted-foreground">{notice}</p> : null}
      <form onSubmit={createProject} className="card grid gap-3 p-6 md:grid-cols-2">
        <h2 className="font-display text-lg md:col-span-2">New project</h2>
        <input className="input md:col-span-2" placeholder="Project name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
        <select className="input" value={form.owner_employee_id || ""} onChange={(event) => setForm({ ...form, owner_employee_id: Number(event.target.value) })}>
          {employees.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
        </select>
        <input className="input" type="datetime-local" value={form.due_at} onChange={(event) => setForm({ ...form, due_at: event.target.value })} required aria-label="Due date and time in PKT" />
        <fieldset className="md:col-span-2">
          <legend className="text-sm">Members</legend>
          <div className="mt-2 flex max-h-36 flex-wrap gap-2 overflow-auto">
            {employees.filter((person) => person.id !== form.owner_employee_id).map((person) => (
              <label key={person.id} className="inline-flex items-center gap-2 rounded-full border border-[#cfdce7] px-3 py-1 text-sm">
                <input type="checkbox" checked={memberIds.includes(person.id)} onChange={(event) => setMemberIds((current) => event.target.checked ? [...current, person.id] : current.filter((id) => id !== person.id))} />
                {person.name}
              </label>
            ))}
          </div>
        </fieldset>
        <textarea className="input md:col-span-2 min-h-20" placeholder="Description" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
        <button type="submit" className="btn-primary md:col-span-2">Create project</button>
      </form>
      {missing.length ? (
        <section className="card space-y-3 p-6">
          <h2 className="font-display text-lg">Projects missing a due date</h2>
          {missing.map((project) => (
            <div key={project.id} className="flex flex-wrap items-center gap-2">
              <span className="min-w-40 font-medium">{project.name}</span>
              <input className="input max-w-xs" type="datetime-local" value={dueDrafts[project.id] || ""} onChange={(event) => setDueDrafts({ ...dueDrafts, [project.id]: event.target.value })} aria-label={`Due time for ${project.name}`} />
              <button type="button" className="btn-secondary" onClick={() => saveDue(project.id)}>Set due time</button>
            </div>
          ))}
        </section>
      ) : null}
      <div className="grid gap-3">
        {projects.map((project) => (
          <article key={project.id} className="card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-medium">{project.name}</h2>
                <p className="text-sm text-muted-foreground">{project.owner_name} · {project.due_label || "No due time"}</p>
              </div>
              {project.overdue ? <span className="rounded-full bg-red-100 px-2 py-1 text-xs font-medium text-red-800">Overdue</span> : <span className="text-xs capitalize text-muted-foreground">{project.status}</span>}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
