import "server-only";
import { resendIdempotencyKey, resendRequestIntervalMs } from "@/lib/notifications/retry";

export async function sendNotificationEmail(input: { id: string; to: string; event: string }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!apiKey || !from || !appUrl) throw new Error("Notification email delivery is not configured.");
  const { renderNotificationEmail } = await import("@/lib/notifications/email-template");
  const template = renderNotificationEmail(input.event, appUrl);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": resendIdempotencyKey(input.id) },
    body: JSON.stringify({ from, to: input.to, ...template }),
    signal: AbortSignal.timeout(15000),
  });
  const minimumIntervalMs = resendRequestIntervalMs(response.headers.get("ratelimit-limit"));
  if (!response.ok) {
    const retryAfter = Number(response.headers.get("retry-after"));
    throw Object.assign(new Error(`Resend returned HTTP ${response.status}.`), { retryAfter: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined });
  }
  return minimumIntervalMs;
}
