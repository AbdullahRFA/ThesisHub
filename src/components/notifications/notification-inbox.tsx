"use client";

import { useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";

type Notice = { id: string; event: string; data: Record<string, unknown>; read_at: string | null; created_at: string; departments: { timezone: string } };

export function NotificationInbox({ userId }: { userId: string }) {
  const [notices, setNotices] = useState<Notice[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const refresh = useCallback(async () => {
    const response = await fetch("/api/notifications?limit=10", { cache: "no-store" });
    if (!response.ok) return;
    const result = await response.json() as { data: Notice[]; unreadCount: number };
    setNotices(result.data);
    setUnreadCount(result.unreadCount);
  }, []);

  useEffect(() => {
    const initialRefresh = window.setTimeout(() => { void refresh(); }, 0);
    const client = getSupabaseBrowserClient();
    const channel = client.channel(`notifications:${userId}`).on("postgres_changes", {
      event: "INSERT", schema: "public", table: "notifications", filter: `recipient_id=eq.${userId}`,
    }, () => { void refresh(); }).subscribe();
    return () => { window.clearTimeout(initialRefresh); void client.removeChannel(channel); };
  }, [refresh, userId]);

  async function markRead(id: string) {
    const response = await fetch(`/api/notifications/${id}`, { method: "PATCH" });
    if (response.ok) await refresh();
  }

  return <details className="relative">
    <summary className="cursor-pointer list-none rounded-lg border px-3 py-2 text-sm font-semibold">Notifications <span aria-label={`${unreadCount} unread`}>({unreadCount})</span></summary>
    <section className="absolute right-0 z-20 mt-2 max-h-96 w-80 overflow-auto rounded-xl border bg-white p-3 shadow-lg" aria-label="Notifications">
      <h2 className="font-semibold">Recent notifications</h2>
      {notices.length ? <ul className="mt-2 divide-y">{notices.map((notice) => <li key={notice.id} className="py-3">
        <p className={notice.read_at ? "text-sm text-slate-600" : "text-sm font-semibold"}>{notice.event.replaceAll(".", " ").replaceAll("_", " ")}</p>
        <time className="text-xs text-slate-500" dateTime={notice.created_at}>{new Date(notice.created_at).toLocaleString(undefined, { timeZone: notice.departments.timezone })}</time>
        {!notice.read_at && <button className="ml-2 text-xs text-blue-700 underline" onClick={() => void markRead(notice.id)}>Mark read</button>}
      </li>)}</ul> : <p className="mt-2 text-sm text-slate-600">No notifications yet.</p>}
    </section>
  </details>;
}
