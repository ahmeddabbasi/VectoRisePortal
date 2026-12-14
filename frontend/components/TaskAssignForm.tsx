"use client";

import { useRef, useState } from "react";
import { api } from "@/lib/api";

type Person = { id: number; name: string };
const PRIORITIES = ["low", "medium", "high", "urgent"];
const TYPES = [
  { value: "general", label: "General" },
  { value: "outreach", label: "Outreach" },
  { value: "research", label: "Research" },
];
const MAX_FILES = 5;
const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPT = ".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp,application/pdf,application/msword,image/jpeg,image/png,image/webp";

type Fields = {
  title: string;
  description: string;
  assigned_employee_id: string;
  priority: string;
  task_type: string;
  due_date: string;
  estimated_minutes: string;
  notes: string;
};

const EMPTY: Fields = {
  title: "",
  description: "",
  assigned_employee_id: "",
  priority: "medium",
  task_type: "general",
  due_date: "",
  estimated_minutes: "",
  notes: "",
};

function problems(fields: Fields, files: File[], requireAssignee: boolean) {
  const errors: Record<string, string> = {};
  const title = fields.title.trim();
  if (!title) errors.title = "Title is required";
  else if (title.length > 255) errors.title = "Must be 255 characters or fewer";
  if (fields.description.length > 4000) errors.description = "Must be 4000 characters or fewer";
  if (fields.notes.length > 4000) errors.notes = "Must be 4000 characters or fewer";
  if (requireAssignee && !fields.assigned_employee_id) errors.assigned_employee_id = "Choose an employee";
  if (!PRIORITIES.includes(fields.priority)) errors.priority = "Choose a priority";
  if (fields.due_date && !/^\d{4}-\d{2}-\d{2}$/.test(fields.due_date)) errors.due_date = "Choose a valid date";
  if (fields.estimated_minutes !== "") {
    const minutes = Number(fields.estimated_minutes);
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > 10000) errors.estimated_minutes = "Enter a whole number from 0 to 10000";
  }
  if (files.length > MAX_FILES) errors.files = `Attach up to ${MAX_FILES} files`;
  const tooBig = files.find((file) => file.size > MAX_BYTES);
  if (tooBig) errors.files = `${tooBig.name} is larger than 10 MB`;
  const badType = files.find((file) => !/\.(pdf|doc|docx|jpg|jpeg|png|webp)$/i.test(file.name));
  if (badType) errors.files = `${badType.name} must be a PDF, DOC, DOCX, JPG, or PNG`;
  return errors;
}

function Field({
  id,
  label,
  required,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  hint: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
        {required ? <span className="text-red-700"> * <span className="font-normal">Required</span></span> : null}
      </label>
      <div className="mt-1">{children}</div>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      {error ? <p className="mt-1 text-xs text-red-700" role="alert">{error}</p> : null}
    </div>
  );
}

export function TaskAssignForm({
  mode,
  people = [],
  employeeId,
  onSaved,
}: {
  mode: "admin" | "team" | "self";
  people?: Person[];
  employeeId?: number;
  onSaved: () => Promise<void> | void;
}) {
  const [fields, setFields] = useState<Fields>({ ...EMPTY, assigned_employee_id: employeeId ? String(employeeId) : "" });
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const refs = useRef<Record<string, HTMLElement | null>>({});
  const assignee = mode === "self" ? "" : String(employeeId || fields.assigned_employee_id);
  const current = { ...fields, assigned_employee_id: assignee };
  const invalid = problems(current, files, mode !== "self" && !employeeId);
  const blocked = busy || Boolean(invalid.title || invalid.assigned_employee_id || invalid.priority || invalid.estimated_minutes || invalid.files || invalid.description || invalid.notes || invalid.due_date);

  function set<K extends keyof Fields>(key: K, value: Fields[K]) {
    setFields((item) => ({ ...item, [key]: value }));
    setErrors((item) => ({ ...item, [key]: "" }));
  }

  function addFiles(list: File[]) {
    setFiles((currentFiles) => {
      const next = [...currentFiles];
      list.forEach((file) => {
        if (!next.some((item) => item.name === file.name && item.size === file.size) && next.length < MAX_FILES) next.push(file);
      });
      return next;
    });
    setErrors((item) => ({ ...item, files: "" }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const nextErrors = problems(current, files, mode !== "self" && !employeeId);
    setErrors(nextErrors);
    const first = Object.keys(nextErrors)[0];
    if (first) {
      refs.current[first]?.focus();
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const payload: Record<string, string> = {
        title: current.title.trim(),
        description: current.description.trim(),
        priority: current.priority,
        task_type: current.task_type,
        due_date: current.due_date,
        notes: current.notes.trim(),
      };
      if (current.estimated_minutes) payload.estimated_minutes = current.estimated_minutes;
      if (mode === "self" && files.length) {
        await api.createEmployeeTaskWithDocuments(payload, files, (value) => {
          setProgress(Object.fromEntries(files.map((file) => [file.name, value])));
        });
      } else if (mode === "self") {
        await api.createEmployeeTask({
          title: payload.title,
          description: payload.description || null,
          priority: payload.priority,
          due_date: payload.due_date || null,
          task_type: payload.task_type,
          notes: payload.notes || null,
        });
      } else if (files.length) {
        const target = Number(employeeId || current.assigned_employee_id);
        await api.assignTaskWithInstructions(target, payload, files, (value) => {
          setProgress(Object.fromEntries(files.map((file) => [file.name, value])));
        });
      } else if (mode === "admin") {
        await api.createTask({
          ...payload,
          description: payload.description || null,
          notes: payload.notes || null,
          due_date: payload.due_date || null,
          estimated_minutes: payload.estimated_minutes ? Number(payload.estimated_minutes) : null,
          assigned_employee_id: Number(current.assigned_employee_id),
          auto_checklist: true,
        });
      } else {
        await api.assignTeamTask(Number(employeeId), {
          title: payload.title,
          description: payload.description || null,
          priority: payload.priority,
          task_type: payload.task_type,
          due_date: payload.due_date || null,
          estimated_minutes: payload.estimated_minutes ? Number(payload.estimated_minutes) : null,
          notes: payload.notes || null,
          assigned_employee_id: Number(employeeId),
        });
      }
      setFields({ ...EMPTY, assigned_employee_id: employeeId ? String(employeeId) : "" });
      setFiles([]);
      setProgress({});
      setNotice(mode === "self" ? (files.length ? "Task submitted with documents." : "Task submitted for approval.") : files.length ? "Task assigned with documents." : "Task assigned.");
      await onSaved();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "The task was not saved";
      setNotice(message);
      setErrors((item) => ({ ...item, form: message }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-6 p-6" noValidate>
      <section className="space-y-4">
        <h2 className="font-display text-lg">Basic info</h2>
        <Field id="task-title" label="Title" required hint="A short name for the work, up to 255 characters." error={errors.title}>
          <input id="task-title" ref={(node) => { refs.current.title = node; }} className="input w-full" value={fields.title} onChange={(event) => set("title", event.target.value)} aria-invalid={Boolean(errors.title)} />
        </Field>
        <Field id="task-description" label="Description" hint="What needs to be done. Optional, up to 4000 characters." error={errors.description}>
          <textarea id="task-description" ref={(node) => { refs.current.description = node; }} className="input min-h-24 w-full" value={fields.description} onChange={(event) => set("description", event.target.value)} />
        </Field>
      </section>
      <section className="space-y-4">
        <h2 className="font-display text-lg">Assignment and deadline</h2>
        {mode !== "self" && !employeeId ? (
          <Field id="task-assignee" label="Assignee" required hint="The employee who will do this task." error={errors.assigned_employee_id}>
            <select id="task-assignee" ref={(node) => { refs.current.assigned_employee_id = node; }} className="input w-full" value={fields.assigned_employee_id} onChange={(event) => set("assigned_employee_id", event.target.value)}>
              <option value="">Choose an employee</option>
              {people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </Field>
        ) : null}
        <div className="grid gap-4 md:grid-cols-2">
          <Field id="task-priority" label="Priority" required hint="How urgently this should be done." error={errors.priority}>
            <select id="task-priority" className="input w-full" value={fields.priority} onChange={(event) => set("priority", event.target.value)}>
              {PRIORITIES.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
            </select>
          </Field>
          <Field id="task-type" label="Task type" hint="Used for the checklist. General is the default." error={errors.task_type}>
            <select id="task-type" className="input w-full" value={fields.task_type} onChange={(event) => set("task_type", event.target.value)}>
              {TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
            </select>
          </Field>
          <Field id="task-due" label="Due date" hint="Pakistan calendar date. A time of day is not stored." error={errors.due_date}>
            <input id="task-due" ref={(node) => { refs.current.due_date = node; }} className="input w-full" type="date" value={fields.due_date} onChange={(event) => set("due_date", event.target.value)} />
          </Field>
          <Field id="task-minutes" label="Estimated minutes" hint="Optional. Whole minutes from 0 to 10000." error={errors.estimated_minutes}>
            <input id="task-minutes" ref={(node) => { refs.current.estimated_minutes = node; }} className="input w-full" inputMode="numeric" value={fields.estimated_minutes} onChange={(event) => set("estimated_minutes", event.target.value)} />
          </Field>
        </div>
        <Field id="task-notes" label="Notes" hint="Optional extra context, up to 4000 characters." error={errors.notes}>
          <textarea id="task-notes" className="input min-h-20 w-full" value={fields.notes} onChange={(event) => set("notes", event.target.value)} />
        </Field>
      </section>
      <section className="space-y-3">
          <h2 className="font-display text-lg">Documents</h2>
          <div
            className="rounded-xl border border-dashed border-[#0f7ef5]/40 p-4"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              addFiles(Array.from(event.dataTransfer.files));
            }}
          >
            <p className="text-sm">{mode === "self" ? "Attach a document or photo. PDF, DOC, DOCX, JPG, or PNG. Up to 5 files, 10 MB each." : "Instruction files for the assignee. PDF, DOC, DOCX, JPG, or PNG. Up to 5 files, 10 MB each."}</p>
            <p className="mt-1 text-xs text-muted-foreground">Drop files here or choose them. Word .doc files can contain macros. PDF or DOCX is safer.</p>
            <input
              ref={(node) => { refs.current.files = node; }}
              className="mt-3 block w-full text-sm"
              type="file"
              multiple
              accept={ACCEPT}
              aria-label={mode === "self" ? "Task documents" : "Instruction files"}
              onChange={(event) => {
                addFiles(Array.from(event.target.files || []));
                event.target.value = "";
              }}
            />
            {errors.files ? <p className="mt-2 text-xs text-red-700" role="alert">{errors.files}</p> : null}
            <ul className="mt-3 flex flex-wrap gap-2">
              {files.map((file) => (
                <li key={`${file.name}-${file.size}`} className="inline-flex items-center gap-2 rounded-full bg-ink/5 px-3 py-1 text-xs">
                  <span>{file.name}</span>
                  {progress[file.name] ? <span>{progress[file.name]}%</span> : null}
                  <button type="button" className="text-brand" onClick={() => setFiles((currentFiles) => currentFiles.filter((item) => item !== file))} disabled={busy}>Remove</button>
                </li>
              ))}
            </ul>
          </div>
        </section>
      {notice ? <p className={`text-sm ${notice.includes("assigned") || notice.includes("submitted") ? "text-muted-foreground" : "text-red-700"}`} role="status">{notice}</p> : null}
      <button type="submit" className="btn-primary" disabled={blocked}>{busy ? "Saving…" : mode === "self" ? "Submit for approval" : "Assign task"}</button>
    </form>
  );
}
