export function pickTodayTasks<T extends { id: number; deadline?: string | null; accepting_submissions?: boolean | null }>(
  activities: T[],
  submittedIds: Set<number> | number[],
  now: number,
  limit?: number,
): Array<{ activity: T; done: boolean; deadlineTime: number }>;
export function todayCompletionPercent(tasks: Array<{ done: boolean }>): number;
