export type ProgressTask = { weight: number | string; status: string };

export function calculateApprovedProgress(tasks: readonly ProgressTask[]): number {
  const total = tasks.reduce((sum, task) => task.status === "approved" ? sum + Number(task.weight) : sum, 0);
  return Math.round((total + Number.EPSILON) * 100) / 100;
}

export function hasCompleteTaskWeights(tasks: readonly Pick<ProgressTask, "weight" | "status">[]): boolean {
  const total = tasks.reduce((sum, task) => task.status === "cancelled" ? sum : sum + Number(task.weight), 0);
  return Math.round((total + Number.EPSILON) * 100) / 100 === 100;
}

export function isStageApproved(tasks: readonly (Pick<ProgressTask, "status"> & { stage: string })[], stage: string): boolean {
  return tasks.every((task) => task.stage !== stage || task.status !== "open");
}
