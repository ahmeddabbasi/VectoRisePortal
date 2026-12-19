"use client";



import { useState } from "react";

import { PageHeader } from "@/components/PageHeader";
import { TableSkeleton } from "@/components/InlineSkeleton";

import { RuleViolationAlert } from "@/components/RuleViolationAlert";
import { TaskDocuments } from "@/components/TaskDocuments";
import { TaskAssignForm } from "@/components/TaskAssignForm";
import { StatusBadge } from "@/components/StatusBadge";

import { api } from "@/lib/api";
import { EXCEPTION_GUIDES, getApiError, type ViolationDetail } from "@/lib/violations";
import { useCachedQuery } from "@/lib/useApiQuery";



export default function EmployeeTasksPage() {

  const { data: tasks, loading, setData: setTasks } = useCachedQuery("/api/employee/tasks", () => api.employeeTasks());

  const [activeTimer, setActiveTimer] = useState<number | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [alert, setAlert] = useState<ViolationDetail | null>(null);
  const [filter, setFilter] = useState("all");
  const [latePrompt, setLatePrompt] = useState<number | null>(null);
  const [delayReason, setDelayReason] = useState("");



  async function reload() {
    setTasks(await api.employeeTasks());
  }

  async function runTaskAction(action: () => Promise<void>, rollback?: () => void) {
    setAlert(null);
    try {
      await action();
    } catch (err) {
      rollback?.();
      const { message, violation } = getApiError(err);
      if (violation) setAlert(violation);
      else setError(message);
    }
  }

  async function toggleItem(taskId: number, itemId: number, completed: boolean) {
    const previous = tasks;
    setTasks((rows: any) => (rows || []).map((task: any) => task.id !== taskId ? task : {
      ...task,
      checklist_items: task.checklist_items.map((item: any) => item.id === itemId ? { ...item, is_completed: !completed } : item),
    }));
    await runTaskAction(async () => {
      const result = await api.toggleChecklist(taskId, itemId, !completed);
      setTasks((rows: any) => (rows || []).map((task: any) => task.id !== taskId ? task : { ...task, progress: result.progress }));
    }, () => setTasks(previous));
  }

  async function updateStatus(taskId: number, status: string, reason?: string) {
    const previous = tasks;
    const task = (tasks || []).find((row: any) => row.id === taskId);
    const late = status === "completed" && (task?.overdue || task?.status === "overdue");
    setTasks((rows: any) => (rows || []).map((row: any) => row.id !== taskId ? row : {
      ...row,
      status,
      display_status: late ? "completed_late" : status,
      completed_late: late,
      progress: status === "completed" ? 100 : row.progress,
    }));
    await runTaskAction(async () => {
      const saved = await api.updateEmployeeTask(taskId, { status, delay_reason: reason || undefined, version: task?.version });
      setTasks((rows: any) => (rows || []).map((row: any) => row.id === taskId ? { ...row, ...saved } : row));
    }, () => setTasks(previous));
  }

  async function startTimer(taskId: number) {
    setAlert(null);
    try {
      const res = await api.startTimer(taskId);
      setActiveTimer(res.id);
    } catch (err) {
      const { message, violation } = getApiError(err);
      if (violation) setAlert(violation);
      else setError(message);
    }
  }

  async function stopTimer() {
    if (!activeTimer) return;
    await runTaskAction(async () => {
      await api.stopTimer(activeTimer);
      setActiveTimer(null);
    });
  }




  const rows = tasks ?? [];
  const pending = rows.filter((t) => t.status === "pending_approval");
  const rejected = rows.filter((t) => t.status === "rejected");
  const active = rows.filter((t) => t.status !== "pending_approval" && t.status !== "rejected").filter((task) => {
    if (filter === "overdue") return task.overdue || task.status === "overdue";
    if (filter === "late") return task.completed_late;
    return true;
  });

  return (

    <div className="space-y-8">

      <PageHeader

        eyebrow="Employee"

        title="My Tasks"

        description="Submit daily tasks for approval and manage assigned work."

      />

      {alert ? <RuleViolationAlert violation={alert} onDismiss={() => setAlert(null)} /> : null}

      <TaskAssignForm mode="self" onSaved={reload} />
      {error ? <p className="text-sm text-red-600">{error}</p> : null}



      {activeTimer ? (

        <div className="card flex items-center justify-between p-4">

          <span className="text-sm">Timer running...</span>

          <button type="button" className="btn-secondary" onClick={stopTimer}>Stop Timer</button>

        </div>

      ) : null}



      {!tasks && loading ? <TableSkeleton rows={5} /> : null}

      {pending.length ? (

        <div className="space-y-4">

          <h2 className="font-display text-lg">Awaiting approval</h2>

          {pending.map((task) => (

            <div key={task.id} className="card border-l-4 border-l-violet-400 p-6">

              <div className="flex flex-wrap items-start justify-between gap-3">

                <div>

                  <p className="font-display text-lg">{task.title}</p>

                  <p className="text-sm text-muted-foreground">{task.description}</p>

                </div>

                <StatusBadge status={task.status} />

              </div>

              {task.due_date ? <p className="mt-2 text-sm text-muted-foreground">Due: {task.due_date}</p> : null}
              <TaskDocuments taskId={task.id} uploadKinds={["submission"]} />

            </div>

          ))}

        </div>

      ) : null}

      {rejected.length ? (
        <div className="space-y-4">
          <h2 className="font-display text-lg">Rejected tasks</h2>
          {rejected.map((task) => (
            <div key={task.id} className="card border-l-4 border-l-red-400 p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-display text-lg">{task.title}</p>
                  <p className="text-sm text-muted-foreground">{task.description}</p>
                  {task.notes ? <p className="mt-2 text-sm text-red-700">Reason: {task.notes}</p> : null}
                </div>
                <StatusBadge status={task.status} />
              </div>
              <RuleViolationAlert
                className="mt-4"
                violation={{
                  code: "task_rejected",
                  title: "This task was not approved",
                  message: task.notes || "Admin did not approve this task submission.",
                  severity: "error",
                  link: "/employee/tasks",
                  steps: [
                    "Review the rejection reason above.",
                    "Submit a new task with clearer details if you still need the work logged.",
                    "Contact your manager if you disagree with the decision.",
                  ],
                }}
              />
            </div>
          ))}
        </div>
      ) : null}

      <div className="space-y-4">

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg">Assigned & approved tasks</h2>
          <label className="text-sm">Show
            <select className="input ml-2" value={filter} onChange={(event) => setFilter(event.target.value)}>
              <option value="all">All</option>
              <option value="overdue">Overdue</option>
              <option value="late">Completed late</option>
            </select>
          </label>
        </div>

        {active.length === 0 ? <p className="text-sm text-muted-foreground">No active tasks yet.</p> : null}

        {active.map((task) => (

          <div key={task.id} className="card grid gap-6 p-6 lg:grid-cols-2">

            <div className="min-w-0 space-y-4">

            <div className="flex flex-wrap items-start justify-between gap-3">

              <div>

                <p className="font-display text-lg">{task.title}</p>

                <p className="text-sm text-muted-foreground">{task.description}</p>

              </div>

              <StatusBadge status={task.display_status || task.status} />

            </div>
            {task.late_label ? <p className="text-sm text-muted-foreground">{task.late_label}</p> : null}
            {task.edited_at ? <p className="text-xs text-muted-foreground">Edited</p> : null}

            {task.overdue || task.status === "overdue" ? (
              <RuleViolationAlert className="mt-4" violation={EXCEPTION_GUIDES.overdue_task} />
            ) : null}

            <div className="mt-4 flex flex-wrap gap-3 text-sm text-muted-foreground">

              <span>Progress: {task.progress}%</span>

              <span>Est: {task.estimated_minutes ?? "—"} min</span>

              <span>Actual: {task.actual_minutes ?? "—"} min</span>

              {task.due_date ? <span>Due: {task.due_date}</span> : null}

            </div>

            <div className="mt-4 flex flex-wrap gap-2">

              {task.status === "not_started" || task.status === "overdue" || task.overdue ? (
                <button type="button" className="btn-secondary text-xs" onClick={() => updateStatus(task.id, "in_progress")}>Start</button>
              ) : null}

              {task.status !== "completed" && task.status !== "cancelled" ? (
                <>
                  {task.status === "in_progress" ? <button type="button" className="btn-secondary text-xs" onClick={() => startTimer(task.id)}>Start Timer</button> : null}
                  <button type="button" className="btn-primary text-xs" onClick={() => {
                    if (task.overdue || task.status === "overdue") setLatePrompt(task.id);
                    else updateStatus(task.id, "completed");
                  }}>Complete</button>
                </>
              ) : null}
              {latePrompt === task.id ? (
                <div className="w-full rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                  <p>This task is overdue. It will be recorded as completed late.</p>
                  <label className="mt-2 block">Reason for delay (optional)
                    <input className="input mt-1" value={delayReason} onChange={(event) => setDelayReason(event.target.value)} />
                  </label>
                  <div className="mt-2 flex gap-2">
                    <button type="button" className="btn-primary text-xs" onClick={() => { updateStatus(task.id, "completed", delayReason); setLatePrompt(null); setDelayReason(""); }}>Complete late</button>
                    <button type="button" className="btn-secondary text-xs" onClick={() => setLatePrompt(null)}>Cancel</button>
                  </div>
                </div>
              ) : null}

            </div>

            {task.checklist_items?.length ? (

              <ul className="mt-4 space-y-2">

                {task.checklist_items.map((item: any) => (

                  <li key={item.id} className="flex items-center gap-2 text-sm">

                    <input

                      type="checkbox"

                      checked={item.is_completed}

                      onChange={() => toggleItem(task.id, item.id, item.is_completed)}

                    />

                    {item.label}

                  </li>

                ))}

              </ul>

            ) : null}

            </div>

            <TaskDocuments taskId={task.id} uploadKinds={["submission"]} />

          </div>

        ))}

      </div>

    </div>

  );

}


