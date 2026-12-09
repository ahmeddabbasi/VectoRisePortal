"use client";

import { useEffect, useState } from "react";
import { DataTable } from "@/components/DataTable";
import { PageHeader } from "@/components/PageHeader";
import { TableSkeleton } from "@/components/InlineSkeleton";
import { StatusBadge } from "@/components/StatusBadge";
import { DocumentList, TaskDocuments } from "@/components/TaskDocuments";
import { api } from "@/lib/api";
import { getApiError } from "@/lib/violations";
import { useApiQuery } from "@/lib/useApiQuery";

export default function AdminTasksPage() {
  const { data, loading, setData } = useApiQuery(
    () => Promise.all([api.hrmTasks(), api.adminEmployees()]).then(([tasks, employees]) => ({ tasks, employees })),
    () => {
      const tasks = api.getCached<any[]>("/api/hrm/tasks");
      const employees = api.getCached<any[]>("/api/admin/employees");
      return tasks && employees ? { tasks, employees } : null;
    },
  );
  const tasks = data?.tasks ?? [];
  const employees = data?.employees ?? [];
  const [documents, setDocuments] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [openTask, setOpenTask] = useState<number | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [form, setForm] = useState({
    title: "",
    description: "",
    assigned_employee_id: 0,
    priority: "medium",
    task_type: "outreach",
    due_date: "",
    estimated_minutes: 60,
  });

  async function load() {
    const [taskRows, emps] = await Promise.all([api.hrmTasks(), api.adminEmployees()]);
    setData({ tasks: taskRows, employees: emps });
    try {
      setDocuments(await api.adminTaskDocuments());
    } catch {
      setDocuments([]);
    }
    if (emps[0] && !form.assigned_employee_id) setForm((f) => ({ ...f, assigned_employee_id: emps[0].id }));
  }

  useEffect(() => {
    api.adminTaskDocuments().then(setDocuments).catch(() => setDocuments([]));
  }, []);

  useEffect(() => {
    if (!employees.length) return;
    setForm((current) => (
      employees.some((employee) => employee.id === current.assigned_employee_id)
        ? current
        : { ...current, assigned_employee_id: employees[0].id }
    ));
  }, [employees]);

  async function assignTask(e: React.FormEvent) {
    e.preventDefault();
    if (!form.assigned_employee_id || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const created = await api.createTask({ ...form, due_date: form.due_date || null, auto_checklist: true });
      const attached = files;
      const failed: string[] = [];
      for (const file of attached) {
        try {
          await api.uploadTaskFile(created.id, file, "instruction");
        } catch {
          failed.push(file.name);
        }
      }
      setForm((current) => ({ ...current, title: "", description: "" }));
      setFiles([]);
      if (created?.id) setOpenTask(created.id);
      setNotice(failed.length ? `Task assigned. These files were not saved: ${failed.join(", ")}` : attached.length ? "Task assigned with documents." : "Task assigned.");
      await load();
    } catch (err) {
      setNotice(getApiError(err).message);
    } finally {
      setBusy(false);
    }
  }

  async function approveTask(id: number) {
    await api.approveTask(id);
    await load();
  }

  async function rejectTask(id: number) {
    const reason = window.prompt("Rejection reason (optional):") || undefined;
    await api.rejectTask(id, reason);
    await load();
  }

  const empMap = Object.fromEntries(employees.map((e) => [e.id, e.name]));
  const pending = tasks.filter((t) => t.status === "pending_approval");

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Admin" title="Task Management" description="Approve employee tasks, assign work, and track progress." />

      {pending.length ? (
        <section className="space-y-3">
          <h2 className="font-display text-lg">Pending approval ({pending.length})</h2>
          <DataTable minWidth="36rem">
            <thead className="table-head">
              <tr>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Due</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pending.map((t) => (
                <tr key={t.id} className="table-row">
                  <td className="px-4 py-3">
                    <p className="font-medium">{t.title}</p>
                    {t.description ? <p className="text-xs text-muted-foreground">{t.description}</p> : null}
                  </td>
                  <td className="px-4 py-3">{empMap[t.assigned_employee_id] || `#${t.assigned_employee_id}`}</td>
                  <td className="px-4 py-3">{t.due_date || "—"}</td>
                  <td className="px-4 py-3">{t.priority}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button type="button" className="btn-primary text-xs" onClick={() => approveTask(t.id)}>Approve</button>
                      <button type="button" className="btn-secondary text-xs" onClick={() => rejectTask(t.id)}>Reject</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </section>
      ) : null}

      <form onSubmit={assignTask} className="card grid gap-4 p-6 md:grid-cols-2">
        <h2 className="font-display text-lg md:col-span-2">Assign task to employee</h2>
        <input className="input md:col-span-2" placeholder="Task title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
        <textarea className="input md:col-span-2 min-h-20" placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <select className="input" value={form.assigned_employee_id || ""} onChange={(e) => setForm({ ...form, assigned_employee_id: Number(e.target.value) })} required>
          <option value="" disabled>Choose an employee</option>
          {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
        <select className="input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
          {["low", "medium", "high", "urgent"].map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <select className="input" value={form.task_type} onChange={(e) => setForm({ ...form, task_type: e.target.value })}>
          <option value="outreach">Outreach</option>
          <option value="research">Research</option>
          <option value="general">General</option>
        </select>
        <input className="input" type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
        <input className="input" type="number" placeholder="Est. minutes" value={form.estimated_minutes} onChange={(e) => setForm({ ...form, estimated_minutes: Number(e.target.value) })} />
        <label
          className="block rounded-xl border border-dashed border-[#0f7ef5]/40 p-4 text-sm md:col-span-2"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            setFiles(Array.from(event.dataTransfer.files).slice(0, 5));
          }}
        >
          Task documents (PDF, DOC, or DOCX, up to 5 files, 10 MB each). Drop them here or choose files.
          <input className="mt-2 block w-full text-sm" type="file" multiple accept=".pdf,.doc,.docx,application/pdf,application/msword" onChange={(event) => setFiles(Array.from(event.target.files || []).slice(0, 5))} />
          {files.length ? <span className="mt-2 block text-xs text-muted-foreground">{files.map((file) => file.name).join(", ")}</span> : null}
        </label>
        {notice ? <p className={`text-sm md:col-span-2 ${notice.startsWith("Task assigned") && !notice.includes("not saved") ? "text-muted-foreground" : "text-red-600"}`}>{notice}</p> : null}
        <button type="submit" className="btn-primary md:col-span-2" disabled={busy || !form.assigned_employee_id}>{busy ? "Assigning…" : "Assign Task"}</button>
      </form>

      {!data && loading ? <TableSkeleton rows={8} /> : null}
      <DataTable minWidth="40rem">
          <thead className="table-head">
            <tr>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Priority</th>
              <th className="px-4 py-3">Due</th>
              <th className="px-4 py-3">Progress</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((t) => (
              <tr key={t.id} className="table-row">
                <td className="px-4 py-3"><button type="button" className="text-left font-medium text-brand" onClick={() => setOpenTask(openTask === t.id ? null : t.id)}>{t.title}</button></td>
                <td className="px-4 py-3">{empMap[t.assigned_employee_id] || `#${t.assigned_employee_id}`}</td>
                <td className="px-4 py-3">{t.priority}</td>
                <td className="px-4 py-3">{t.due_date || "—"}</td>
                <td className="px-4 py-3">{t.progress}%</td>
                <td className="px-4 py-3"><StatusBadge status={t.status} /></td>
              </tr>
            ))}
          </tbody>
      </DataTable>
      <section className="card space-y-4 p-6">
        {openTask ? <TaskDocuments taskId={openTask} uploadKinds={["instruction", "submission"]} /> : null}
        <h2 className="font-display text-lg">Documents submitted for review</h2>
        <p className="text-sm text-muted-foreground">Download saves the file to this device. Files stay in the database.</p>
        <DocumentList rows={documents} />
      </section>
    </div>
  );
}
