"use client";

import { ArrowLeft, Megaphone } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { usePortalStatus } from "@/contexts/PortalStatusContext";
import { api, downloadAuthedFile, fetchAuthedBlob } from "@/lib/api";
import { formatPkt, formatPktTime } from "@/lib/time";
import { CHAT_ACCEPT, CHAT_HINT, CHAT_PATTERN, chatFileError } from "@/lib/uploads";
import { useAuth } from "@/contexts/AuthContext";

type View = "announcements" | "chat";

export function ChatPanel({ eyebrow }: { eyebrow: string }) {
  const [view, setView] = useState<View>("announcements");
  const [mobileContent, setMobileContent] = useState(false);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [conversations, setConversations] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<{ file: File; error?: string; progress?: number }[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const sendingRef = useRef(false);
  const composerRef = useRef<HTMLInputElement>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const { user } = useAuth();
  const bottomRef = useRef<HTMLDivElement>(null);
  const searchParams = useSearchParams();
  const { setChatUnread, refresh } = usePortalStatus();
  const hasUnread = conversations.some((conversation) => conversation.unread_count > 0);

  async function markAllRead() {
    const previous = conversations;
    setConversations(previous.map((conversation) => ({ ...conversation, unread_count: 0 })));
    setChatUnread(0);
    try {
      await api.markAllChatRead();
    } catch (err) {
      setConversations(previous);
      refresh();
    }
  }

  async function loadConversations() {
    setConversations(await api.chatConversations());
  }

  async function loadAnnouncements() {
    setAnnouncements(await api.chatAnnouncements());
  }

  useEffect(() => {
    Promise.all([api.chatConversations(), api.chatUsers(), api.chatAnnouncements()]).then(([convs, chatUsers, anns]) => {
      setConversations(convs);
      setUsers(chatUsers);
      setAnnouncements(anns);
    });
  }, []);

  useEffect(() => {
    const requested = Number(searchParams.get("conversation"));
    if (!Number.isInteger(requested) || requested <= 0) return;
    if (!conversations.some((conversation) => conversation.id === requested)) return;
    setView("chat");
    setActiveId(requested);
    setMobileContent(true);
  }, [conversations, searchParams]);

  useEffect(() => {
    if (view !== "chat" || !activeId) return;
    const refresh = () => {
      Promise.all([api.chatMessages(activeId), api.chatConversations()]).then(([msgs, convs]) => {
        setMessages(msgs);
        setConversations(convs);
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
      });
    };
    refresh();
    const interval = setInterval(() => {
      if (document.hidden) return;
      refresh();
    }, 3000);
    return () => clearInterval(interval);
  }, [activeId, view]);

  async function startChat(userId: number) {
    const res = await api.startDirectChat({ user_id: userId });
    await loadConversations();
    setView("chat");
    setActiveId(res.id);
    setMobileContent(true);
  }

  function addFiles(list: FileList | File[]) {
    const next = [...pending];
    for (const file of Array.from(list)) {
      if (!CHAT_PATTERN.test(file.name)) {
        next.push({ file, error: chatFileError(file.name) });
      } else if (file.size > 10 * 1024 * 1024) {
        next.push({ file, error: `${file.name} is larger than 10 MB` });
      } else {
        next.push({ file });
      }
    }
    setPending(next.slice(0, 5));
    setFileError(next.length > 5 ? "A message can have up to 5 files" : null);
  }

  async function send() {
    const ready = pending.filter((item) => !item.error);
    if (!activeId || sendingRef.current || (!draft.trim() && ready.length === 0)) return;
    sendingRef.current = true;
    const text = draft.trim();
    const localId = `local-${Date.now()}`;
    const optimistic = {
      id: localId,
      body: text || "Sent an attachment",
      created_at: new Date().toISOString(),
      is_mine: true,
      send_state: "sending",
      attachments: ready.map((item) => ({ id: item.file.name, name: item.file.name, size_bytes: item.file.size, image: item.file.type.startsWith("image/"), progress: 0 })),
    };
    setMessages((current) => [...current, optimistic]);
    setDraft("");
    setPending([]);
    setFileError(null);
    composerRef.current?.focus();
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const created = await api.sendChatMessage(activeId, text, ready.length > 0);
      setMessages((current) => current.map((row) => row.id === localId ? { ...created, is_mine: true, send_state: "sent", attachments: optimistic.attachments } : row));
      for (const item of ready) {
        await api.uploadChatAttachment(created.id, item.file, (percent) => {
          setMessages((current) => current.map((row) => row.id === created.id ? {
            ...row,
            attachments: (row.attachments || []).map((file: any) => file.name === item.file.name ? { ...file, progress: percent } : file),
          } : row));
        }, controller.signal);
      }
      const saved = await api.chatMessages(activeId);
      setMessages(saved.map((row: any) => row.id === created.id ? { ...row, send_state: "sent" } : row));
      await loadConversations();
    } catch (err: any) {
      setMessages((current) => current.map((row) => row.id === localId ? { ...row, send_state: "failed", retry_text: text, retry_files: ready } : row));
      setFileError(err?.message || "That message could not be sent");
    } finally {
      sendingRef.current = false;
      setLoading(false);
      abortRef.current = null;
    }
  }

  async function retryFailed(message: any) {
    setMessages((current) => current.filter((row) => row.id !== message.id));
    setDraft(message.retry_text || "");
    setPending(message.retry_files || []);
    await send();
  }

  const active = conversations.find((c) => c.id === activeId);
  const showMobileList = !mobileContent;
  const showMobileContent = mobileContent;

  function openAnnouncements() {
    setView("announcements");
    setActiveId(null);
    setMobileContent(true);
  }

  function openChat(id: number) {
    setView("chat");
    setActiveId(id);
    setMobileContent(true);
  }

  function backToList() {
    setMobileContent(false);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={eyebrow}
        title="Messages"
        description="Company announcements and direct messages."
        action={hasUnread ? <button type="button" className="btn-secondary" onClick={markAllRead}>Mark all as read</button> : null}
      />
      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <div className={`card flex max-h-[min(70vh,32rem)] flex-col overflow-hidden lg:max-h-[70vh] ${showMobileList ? "flex" : "hidden lg:flex"}`}>
          <button
            type="button"
            onClick={openAnnouncements}
            className={`m-2 flex items-center gap-2 rounded-xl px-3 py-3 text-left text-sm transition ${view === "announcements" ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200" : "hover:bg-ink/5"}`}
          >
            <Megaphone size={16} className="shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="font-medium">Announcements</p>
              <p className="truncate text-xs opacity-70">Updates from admin</p>
            </div>
          </button>

          <div className="border-t border-ink/10 p-4">
            <p className="kpi-label mb-2">Direct messages</p>
            <select
              className="input w-full text-sm"
              defaultValue=""
              onChange={(e) => {
                const id = Number(e.target.value);
                if (id) startChat(id);
                e.target.value = "";
              }}
            >
              <option value="">Start conversation...</option>
              {users.map((u) => (
                <option key={u.user_id} value={u.user_id}>{u.name} ({u.role})</option>
              ))}
            </select>
          </div>
          <div className="flex-1 overflow-y-auto p-2">
            {conversations.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => openChat(c.id)}
                className={`mb-1 w-full rounded-xl px-3 py-3 text-left text-sm transition ${view === "chat" && activeId === c.id ? "bg-brand/10 text-brand" : "hover:bg-ink/5"}`}
              >
                <p className="font-medium">{c.title}</p>
                <p className="truncate text-xs text-muted-foreground">{c.last_message || "No messages yet"}</p>
                {c.unread_count ? <span className="mt-1 inline-block rounded-full bg-brand px-2 py-0.5 text-[10px] text-white">{c.unread_count}</span> : null}
              </button>
            ))}
          </div>
        </div>

        <div className={`card flex max-h-[min(70vh,32rem)] flex-col overflow-hidden lg:max-h-[70vh] ${showMobileContent ? "flex" : "hidden lg:flex"}`}>
          {view === "announcements" ? (
            <>
              <div className="flex items-center gap-2 border-b border-ink/10 px-4 py-3 font-medium">
                <button type="button" className="rounded-full p-2 hover:bg-ink/5 lg:hidden" onClick={backToList} aria-label="Back">
                  <ArrowLeft size={16} />
                </button>
                Announcements
              </div>
              <div className="flex-1 space-y-4 overflow-y-auto p-4">
                {announcements.length === 0 ? (
                  <p className="py-12 text-center text-sm text-muted-foreground">No announcements yet.</p>
                ) : (
                  announcements.map((a) => (
                    <article key={a.id} className="rounded-2xl border border-amber-200/80 bg-amber-50/50 p-4">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-950">
                          Announcement
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          {formatPkt(a.created_at)} PKT
                        </span>
                      </div>
                      <h3 className="font-display text-lg text-ink">{a.title}</h3>
                      <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{a.body}</p>
                      {a.created_by_name ? (
                        <p className="mt-3 text-xs text-muted-foreground">From {a.created_by_name}</p>
                      ) : null}
                    </article>
                  ))
                )}
              </div>
            </>
          ) : activeId ? (
            <>
              <div className="flex items-center gap-2 border-b border-ink/10 px-4 py-3 font-medium">
                <button type="button" className="rounded-full p-2 hover:bg-ink/5 lg:hidden" onClick={backToList} aria-label="Back">
                  <ArrowLeft size={16} />
                </button>
                <span className="truncate">{active?.title || "Conversation"}</span>
              </div>
              <div className="flex-1 space-y-3 overflow-y-auto p-4">
                {messages.map((m) => (
                  <div key={m.id} className={`flex ${m.is_mine ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[85%] rounded-2xl px-4 py-2 text-sm sm:max-w-[80%] ${m.is_mine ? "bg-brand text-white" : "bg-ink/5"}`}>
                      {!m.is_mine ? <p className="mb-1 text-[10px] font-medium opacity-70">{m.sender_name}</p> : null}
                      {m.body ? <p className="break-words">{m.body}</p> : null}
                      {m.edited ? <p className="text-[10px] opacity-70">Edited</p> : null}
                      {m.send_state === "sending" ? <p className="text-[10px] opacity-70">Sending</p> : null}
                      {m.send_state === "sent" ? <p className="text-[10px] opacity-70">Sent</p> : null}
                      {m.send_state === "failed" ? (
                        <p className="text-[10px]">
                          Failed, tap to retry
                          <button type="button" className="ml-2 underline" onClick={() => retryFailed(m)}>Retry</button>
                          <button type="button" className="ml-2 underline" onClick={() => setMessages((current) => current.filter((row) => row.id !== m.id))}>Delete</button>
                        </p>
                      ) : null}
                      {m.is_mine && !m.deleted && !m.send_state ? (
                        <p className="mt-1 flex gap-2 text-[10px]">
                          <button type="button" className="underline" onClick={() => { setEditingId(m.id); setDraft(m.body); }}>Edit</button>
                          <button type="button" className="underline" onClick={() => { void api.deleteChatMessage(m.id).then(() => activeId ? api.chatMessages(activeId).then(setMessages) : undefined).catch((err) => setFileError(err.message)); }}>Delete</button>
                        </p>
                      ) : null}
                      {(m.attachments || []).map((file: any) => (
                        <ChatAttachmentCard key={file.id} file={file} mine={m.is_mine} admin={user?.role === "admin"} onRemoved={() => activeId && api.chatMessages(activeId).then(setMessages)} />
                      ))}
                      <p className={`mt-1 text-[10px] ${m.is_mine ? "text-white/70" : "text-muted-foreground"}`}>
                        {formatPktTime(m.created_at)}
                      </p>
                    </div>
                  </div>
                ))}
                <div ref={bottomRef} />
              </div>
              <div
                className="border-t border-ink/10 p-3 sm:p-4"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  if (event.dataTransfer.files.length) addFiles(event.dataTransfer.files);
                }}
              >
                {pending.length ? (
                  <ul className="mb-2 space-y-1">
                    {pending.map((item) => (
                      <li key={item.file.name + item.file.size} className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate">{item.file.name} · {Math.max(1, Math.round(item.file.size / 1024))} KB{item.progress != null ? ` · ${item.progress}%` : ""}</span>
                        {item.error ? <span className="text-red-700">{item.error}</span> : null}
                        <button type="button" className="underline" onClick={() => setPending((current) => current.filter((row) => row.file !== item.file))}>Remove</button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {fileError ? <p className="mb-2 text-xs text-red-700" role="alert">{fileError}</p> : null}
                <div className="flex flex-col gap-2 sm:flex-row">
                  <label className="btn-secondary cursor-pointer text-center">
                    Attach
                    <input className="hidden" type="file" accept={`${CHAT_ACCEPT},image/jpeg,image/png`} multiple onChange={(event) => { if (event.target.files) addFiles(event.target.files); event.target.value = ""; }} />
                  </label>
                  <input
                    ref={composerRef}
                    className="input min-w-0 flex-1"
                    placeholder="Type a message..."
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter" || e.shiftKey) return;
                      e.preventDefault();
                      if (editingId) {
                        api.editChatMessage(editingId, draft.trim()).then(() => {
                          setEditingId(null);
                          setDraft("");
                          if (activeId) api.chatMessages(activeId).then(setMessages);
                        }).catch((err) => setFileError(err.message));
                        return;
                      }
                      send();
                    }}
                  />
                  <button type="button" className="btn-primary w-full sm:w-auto" onClick={() => {
                    if (editingId) {
                      api.editChatMessage(editingId, draft.trim()).then(() => {
                        setEditingId(null);
                        setDraft("");
                        if (activeId) api.chatMessages(activeId).then(setMessages);
                      }).catch((err) => setFileError(err.message));
                      return;
                    }
                    send();
                  }} disabled={!draft.trim() && pending.every((item) => item.error)}>{editingId ? "Save" : "Send"}</button>
                  {loading ? <button type="button" className="btn-secondary" onClick={() => abortRef.current?.abort()}>Cancel</button> : null}
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground">{CHAT_HINT}. Up to 5 files, 10 MB each.</p>
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-muted-foreground">
              Select a conversation or view announcements
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ChatAttachmentCard({ file, mine, admin, onRemoved }: { file: any; mine: boolean; admin: boolean; onRemoved: () => void }) {
  const [src, setSrc] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!file.image) return;
    let url = "";
    let active = true;
    fetchAuthedBlob(file.download_path).then((blob) => {
      url = URL.createObjectURL(blob);
      if (active) setSrc(url);
    }).catch(() => undefined);
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file.download_path, file.image]);
  return (
    <div className={`mt-2 rounded-xl px-2 py-2 text-xs ${mine ? "bg-white/15" : "bg-white"}`}>
      {file.image && src ? (
        <button type="button" onClick={() => setOpen(true)} aria-label={`Preview ${file.name}`}>
          <img src={src} alt="" className="mb-1 h-16 w-16 rounded object-cover" />
        </button>
      ) : (
        <p className="font-medium">{file.image ? "Image" : "File"}</p>
      )}
      <p className="truncate">{file.name}</p>
      <p>{Math.max(1, Math.round((file.size_bytes || 0) / 1024))} KB · {formatPkt(file.uploaded_at)}</p>
      <div className="mt-1 flex gap-2">
        <button type="button" className="underline" onClick={() => downloadAuthedFile(file.download_path, file.name)}>Download</button>
        {admin ? <button type="button" className="underline" onClick={() => api.removeChatAttachment(file.id).then(onRemoved)}>Remove</button> : null}
      </div>
      {open && src ? (
        <button type="button" className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f1c2e]/70 p-6" onClick={() => setOpen(false)}>
          <img src={src} alt={file.name} className="max-h-full max-w-full rounded" />
        </button>
      ) : null}
    </div>
  );
}

