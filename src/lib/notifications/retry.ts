export function emailRetryDelaySeconds(attempt: number, retryAfterSeconds = 0): number {
  const exponentialBackoff = Math.min(21_600, 60 * 2 ** Math.max(0, attempt - 1));
  return Math.max(exponentialBackoff, retryAfterSeconds);
}

export function resendIdempotencyKey(notificationId: string): string {
  return `notification/${notificationId}`;
}
