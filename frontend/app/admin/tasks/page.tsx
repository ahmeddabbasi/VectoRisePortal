"use client";

import { useEffect, useState } from "react";
import { DataTable } from "@/components/DataTable";
import { PageHeader } from "@/components/PageHeader";
import { TableSkeleton } from "@/components/InlineSkeleton";
import { StatusBadge } from "@/components/StatusBadge";
import { DocumentList, TaskDocuments } from "@/components/TaskDocuments";
import { TaskAssignForm } from "@/components/TaskAssignForm";
import { api } from "@/lib/api";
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
  const [openTask, setOpenTask] = useState<number | null>(null);

  async function load() {
    const [taskRows, emps] = await Promise.all([api.hrmTasks(), api.adminEmployees()]);
    setData({ tasks: taskRows, employees: emps });
    try {
      setDocuments(await api.adminTaskDocuments());
    } catch {
      setDocuments([]);
    }
  }

  useEffect(() => {
    api.adminTaskDocuments().then(setDocuments).catch(() => setDocuments([]));
  }, []);

  async function approveTask(id: number) {
    const previous = data;
    if (data) setData({ ...data, tasks: data.tasks.map((task) => task.id === id ? { ...task, status: "not_started" } : task) });
    try {
      await api.approveTask(id);
    } catch {
      if (previous) setData(previous);
    }
  }

  async function rejectTask(id: number) {
    const reason = window.prompt("Rejection reason (optional):") || undefined;
    const previous = data;
    if (data) setData({ ...data, tasks: data.tasks.map((task) => task.id === id ? { ...task, status: "rejected" } : task) });
    try {
      await api.rejectTask(id, reason);
    } catch {
      if (previous) setData(previous);
    }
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

      <TaskAssignForm mode="admin" people={employees.map((employee) => ({ id: employee.id, name: employee.name }))} onSaved={load} />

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
