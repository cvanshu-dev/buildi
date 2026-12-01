"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MediaUploader } from "@/components/media-uploader";

type Message = {
  id: string;
  body: string;
  createdAt: string;
  readAt: string | null;
  senderId: string;
  sender: { id: string; name: string };
  attachments?: { id: string; fileName: string; url: string; resourceType: string; bytes: number }[];
};

export function CollaborationMessages({ collaborationId, disabled = false }: { collaborationId: string; disabled?: boolean }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [currentUserId, setCurrentUserId] = useState("");
  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState<{ url: string; publicId: string; resourceType: string; bytes: number; fileName: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [unreadCount, setUnreadCount] = useState(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const firstLoad = useRef(true);

  const refresh = useCallback(async () => {
    const response = await fetch(`/api/collaborations/${collaborationId}/messages?limit=60`, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load messages.");
    setCurrentUserId(data.currentUserId);
    setMessages(data.messages);
    setUnreadCount(data.unreadCount);
    setLoading(false);
    if (firstLoad.current) {
      firstLoad.current = false;
      requestAnimationFrame(() => bottomRef.current?.scrollIntoView({ behavior: "auto" }));
    }
  }, [collaborationId]);

  useEffect(() => {
    let alive = true;
    const poll = async () => {
      try { if (alive) await refresh(); }
      catch (cause) { if (alive) setError(cause instanceof Error ? cause.message : "Unable to load messages."); }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 3500);
    return () => { alive = false; window.clearInterval(timer); };
  }, [refresh]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  async function sendMessage() {
    const body = draft.trim();
    if ((!body && attachments.length === 0) || sending || disabled) return;
    setSending(true);
    setError("");
    try {
      const response = await fetch(`/api/collaborations/${collaborationId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body, attachments }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Message could not be sent.");
      setDraft("");
      setAttachments([]);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Message could not be sent.");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="rounded-2xl bg-white p-4 text-slate-900 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Messages</h2>
          <p className="mt-1 text-xs text-slate-500">Private conversation for this collaboration · updates automatically</p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">{unreadCount ? `${unreadCount} unread` : "Up to date"}</span>
      </div>
      <div className="mt-5 max-h-[min(62vh,680px)] min-h-[360px] space-y-4 overflow-y-auto rounded-2xl bg-[#f6f7fb] p-4 sm:p-5" aria-live="polite" aria-relevant="additions text">
        {loading && <p className="py-8 text-center text-sm text-slate-500">Loading conversation…</p>}
        {!loading && messages.length === 0 && <div className="py-10 text-center"><p className="text-sm font-medium text-slate-700">No messages yet</p><p className="mt-1 text-xs text-slate-500">Start the conversation with the other party.</p></div>}
        {messages.map((message) => {
          const own = message.senderId === currentUserId;
          return (
            <article key={message.id} className={`flex ${own ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[88%] rounded-[22px] px-4 py-3 sm:max-w-[72%] ${own ? "rounded-br-md bg-gradient-to-br from-blue-600 to-indigo-600 text-white" : "rounded-bl-md border border-slate-200/80 bg-white text-slate-900 shadow-sm"}`}>
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  <strong className={`text-xs ${own ? "text-blue-100" : "text-slate-700"}`}>{own ? "You" : message.sender.name}</strong>
                  <time className={`text-[10px] ${own ? "text-blue-100" : "text-slate-400"}`}>{new Date(message.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</time>
                </div>
                {message.body && <p className={`mt-2 whitespace-pre-wrap break-words text-sm leading-6 ${own ? "text-white" : "text-slate-700"}`}>{message.body}</p>}
                {!!message.attachments?.length && <div className="mt-3 space-y-2">{message.attachments.map(file => <div key={file.id} className="space-y-1">{file.resourceType === "video" ? <video controls preload="metadata" src={file.url} className="max-h-64 w-full rounded-xl" /> : file.resourceType === "image" ? <a href={file.url} target="_blank" rel="noreferrer"><img src={file.url} alt={file.fileName} className="max-h-64 max-w-full rounded-xl object-contain" /></a> : null}<a href={file.url} target="_blank" rel="noreferrer" className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs underline ${own ? "bg-white/10 text-white" : "bg-slate-50 text-blue-700"}`}><span aria-hidden="true">↗</span><span className="min-w-0 break-all">{file.fileName}</span><span className="shrink-0 opacity-70">{file.resourceType}</span></a></div>)}</div>}
                {own && <p className="mt-1 text-right text-[10px] text-blue-100">{message.readAt ? "Read" : "Sent"}</p>}
              </div>
            </article>
          );
        })}
        <div ref={bottomRef} />
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      <div className="mt-4 space-y-3 rounded-2xl border border-slate-200 bg-white p-3 focus-within:border-blue-400 focus-within:ring-4 focus-within:ring-blue-50">
        <label className="sr-only" htmlFor={`message-${collaborationId}`}>Write a message</label>
        <textarea id={`message-${collaborationId}`} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void sendMessage(); } }} rows={2} maxLength={3000} disabled={disabled || sending} placeholder={disabled ? "Messaging is closed for this collaboration." : "Message the brand or creator…"} className="min-h-12 max-h-36 w-full resize-y border-0 bg-transparent px-2 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:ring-0 disabled:bg-slate-100" />
        {!!attachments.length && <div className="flex flex-wrap gap-2">{attachments.map((file,index) => <span key={file.publicId} className="rounded-full bg-blue-50 px-3 py-1 text-xs text-blue-800">{file.fileName} <button type="button" onClick={() => setAttachments(items => items.filter((_,i) => i !== index))} aria-label={`Remove ${file.fileName}`}>×</button></span>)}</div>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="min-w-0 flex-1">{!disabled ? <MediaUploader context="chat" collaborationId={collaborationId} accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" maxSizeMb={100} multiple maxFiles={5} onUpload={asset => setAttachments(items => [...items, { url: asset.secure_url, publicId: asset.public_id, resourceType: asset.resource_type, bytes: asset.bytes, fileName: asset.original_filename || "attachment" }])} /> : <p className="text-xs text-slate-400">Chat is closed.</p>}</div>
          <button type="button" onClick={() => void sendMessage()} disabled={disabled || sending || (!draft.trim() && attachments.length === 0)} className="shrink-0 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">{sending ? "Sending…" : "Send"}</button>
        </div>
      </div>
      <p className="mt-2 text-[11px] text-slate-400">Messages are visible only to members of this collaboration. Avoid sharing passwords or payment credentials.</p>
    </section>
  );
}
