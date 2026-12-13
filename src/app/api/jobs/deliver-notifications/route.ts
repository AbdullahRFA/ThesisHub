import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendNotificationEmail } from "@/lib/notifications/email-delivery";
import { emailRetryDelaySeconds } from "@/lib/notifications/retry";

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: { code: "unauthorized", message: "Unauthorized." } }, { status: 401 });
  }

  const admin = getSupabaseAdminClient();
  const { data: claimed, error } = await admin.rpc("claim_notification_emails", { p_limit: 20 });
  if (error) return NextResponse.json({ error: { code: "internal_error", message: "Unable to claim queued email." } }, { status: 500 });

  let sent = 0;
  let failed = 0;
  let minimumIntervalMs = 1000;
  for (const notice of claimed ?? []) {
    try {
      const { data: profile, error: profileError } = await admin.from("profiles").select("email").eq("user_id", notice.recipient_id).maybeSingle();
      if (profileError) throw profileError;
      if (!profile?.email) throw new Error("Recipient has no email address.");
      minimumIntervalMs = await sendNotificationEmail({ id: notice.id, to: profile.email, event: notice.event });
      const { error: updateError } = await admin.from("notifications").update({ email_status: "sent", email_sent_at: new Date().toISOString(), email_claimed_at: null, email_last_error: null }).eq("id", notice.id).eq("email_status", "sending");
      if (updateError) throw updateError;
      sent += 1;
    } catch (deliveryError) {
      const errorMessage = deliveryError instanceof Error ? deliveryError.message.slice(0, 500) : "Email delivery failed.";
      const retryAfter = deliveryError && typeof deliveryError === "object" && "retryAfter" in deliveryError && typeof deliveryError.retryAfter === "number" ? deliveryError.retryAfter : 0;
      const backoffSeconds = emailRetryDelaySeconds(notice.email_attempts, retryAfter);
      await admin.from("notifications").update({
        email_status: "failed", email_claimed_at: null, email_last_error: errorMessage,
        email_next_attempt_at: new Date(Date.now() + backoffSeconds * 1000).toISOString(),
      }).eq("id", notice.id).eq("email_status", "sending");
      failed += 1;
    }
    await new Promise((resolve) => setTimeout(resolve, minimumIntervalMs));
  }
  return NextResponse.json({ claimed: claimed?.length ?? 0, sent, failed }, { headers: { "Cache-Control": "no-store" } });
}
