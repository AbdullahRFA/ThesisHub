import { createHmac } from "node:crypto";

export function hashRateLimitSubject(scope: string, subject: string, secret: string): string {
  return createHmac("sha256", secret).update(`${scope}:${subject}`).digest("hex");
}
