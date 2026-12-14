import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { notify } from "@/lib/notifications";
import { reminderDedupeKey } from "@/lib/notifications/reminders";

const minute = 60_000;

function reminderWindow(days: number) {
  const now = Date.now();
  return { from: new Date(now + days * 86_400_000 - minute).toISOString(), to: new Date(now + days * 86_400_000).toISOString() };
}

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: { code: "unauthorized", message: "Unauthorized." } }, { status: 401 });
  }

  try {
    const admin = getSupabaseAdminClient();
    let created = 0;
    for (const days of [3, 1] as const) {
      const window = reminderWindow(days);
      const [taskResult, groupDeadlineResult, preferenceResult, retentionResult] = await Promise.all([
        admin.from("tasks").select("id,group_id,title,deadline,groups!inner(session_id,group_members(student_user_id),academic_sessions!inner(department_id))").gte("deadline", window.from).lt("deadline", window.to).neq("status", "cancelled"),
        admin.from("academic_sessions").select("id,department_id,group_deadline").eq("status", "open").gte("group_deadline", window.from).lt("group_deadline", window.to),
        admin.from("academic_sessions").select("id,department_id,preference_deadline").eq("status", "open").gte("preference_deadline", window.from).lt("preference_deadline", window.to),
        admin.from("academic_sessions").select("id,department_id,retention_date").neq("status", "data_deleted").gte("retention_date", window.from).lt("retention_date", window.to),
      ]);
      for (const result of [taskResult, groupDeadlineResult, preferenceResult, retentionResult]) if (result.error) throw result.error;

      for (const task of taskResult.data ?? []) {
        const group = task.groups as unknown as { group_members: Array<{ student_user_id: string }>; academic_sessions: Array<{ department_id: string }> };
        for (const member of group.group_members ?? []) {
          await notify({ departmentId: group.academic_sessions[0].department_id, recipientId: member.student_user_id, event: "task.deadline_reminder", data: { taskId: task.id, groupId: task.group_id, title: task.title, deadline: task.deadline, days }, dedupeKey: reminderDedupeKey("task", task.id, member.student_user_id, days) });
          created += 1;
        }
      }

      for (const session of groupDeadlineResult.data ?? []) {
        const { data: members, error } = await admin.from("session_members").select("student_user_id").eq("session_id", session.id).eq("status", "active");
        if (error) throw error;
        for (const member of members ?? []) {
          await notify({ departmentId: session.department_id, recipientId: member.student_user_id, event: "group.deadline_reminder", data: { sessionId: session.id, deadline: session.group_deadline, days }, dedupeKey: reminderDedupeKey("group", session.id, member.student_user_id, days) });
          created += 1;
        }
      }

      for (const session of preferenceResult.data ?? []) {
        const { data: groups, error } = await admin.from("groups").select("id,group_members(student_user_id)").eq("session_id", session.id).eq("state", "pending").is("preference_submitted_at", null);
        if (error) throw error;
        for (const group of groups ?? []) for (const member of group.group_members as Array<{ student_user_id: string }>) {
          await notify({ departmentId: session.department_id, recipientId: member.student_user_id, event: "preferences.deadline_reminder", data: { sessionId: session.id, groupId: group.id, deadline: session.preference_deadline, days }, dedupeKey: reminderDedupeKey("preferences", group.id, member.student_user_id, days) });
          created += 1;
        }
      }

      for (const session of retentionResult.data ?? []) {
        const { data: chairmen, error } = await admin.from("user_roles").select("user_id").eq("department_id", session.department_id).eq("role", "chairman");
        if (error) throw error;
        for (const chairman of chairmen ?? []) {
          await notify({ departmentId: session.department_id, recipientId: chairman.user_id, event: "portal.retention_approaching", data: { sessionId: session.id, retentionDate: session.retention_date, days }, dedupeKey: reminderDedupeKey("retention", session.id, chairman.user_id, days) });
          created += 1;
        }
      }
    }
    const retentionDays = 14 as const;
    const retentionWindow = reminderWindow(retentionDays);
    const { data: retentionSessions, error: retentionError } = await admin.from("academic_sessions")
      .select("id,department_id,retention_date").neq("status", "data_deleted")
      .gte("retention_date", retentionWindow.from).lt("retention_date", retentionWindow.to);
    if (retentionError) throw retentionError;
    for (const session of retentionSessions ?? []) {
      const { data: chairmen, error } = await admin.from("user_roles").select("user_id")
        .eq("department_id", session.department_id).eq("role", "chairman");
      if (error) throw error;
      for (const chairman of chairmen ?? []) {
        await notify({ departmentId: session.department_id, recipientId: chairman.user_id,
          event: "portal.retention_approaching", data: { sessionId: session.id, retentionDate: session.retention_date, days: retentionDays },
          dedupeKey: reminderDedupeKey("retention", session.id, chairman.user_id, retentionDays) });
        created += 1;
      }
    }
    return NextResponse.json({ created }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: { code: "internal_error", message: "The reminder job failed." } }, { status: 500 });
  }
}
