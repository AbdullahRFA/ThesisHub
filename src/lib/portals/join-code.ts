import { createHash } from "node:crypto";
export function hashJoinCode(code: string): string { return createHash("sha256").update(code).digest("hex"); }
export function isJoinCodeUsable(input: { expiresAt: string; revokedAt: string | null }, now = Date.now()): boolean {
  return input.revokedAt === null && new Date(input.expiresAt).getTime() > now;
}
