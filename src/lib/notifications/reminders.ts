export function reminderDedupeKey(kind: "task" | "group" | "preferences" | "retention", recordId: string, recipientId: string, days: 1 | 3 | 14): string {
  return `reminder:${kind}:${recordId}:${recipientId}:${days}`;
}
